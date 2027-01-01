import { secondsAt, beatAt, barsOf, barIndexAt } from './timing.js';
import { WRITTEN_OFFSET } from './theory.js';

const LOOKAHEAD = 0.25; // seconds of sound queued ahead of the clock
const TICK_MS = 60;

/**
 * Plays a prepared song: { melody: [[beat, length, written]], backing: [[beat, length, concert]],
 * tempos, meters, length }. Every start, loop included, is preceded by one bar of clicks.
 */
export class Player {
  constructor(onStop) {
    this.onStop = onStop;
    this.mix = { melody: true, backing: true, click: true };
    this.rate = 1;
    this.loop = null; // { start, end } in beats
    this.playing = false;
    this.rest = 0; // position in beats while stopped
  }

  load(song) {
    this.pause();
    this.song = song;
    this.bars = barsOf(song.meters, song.length);
    this.loop = null;
    this.rest = 0;
  }

  /** Position in beats. Runs negative-going towards the start point during the count-in. */
  get position() {
    if (!this.playing) return this.rest;
    const elapsed = (this.ctx.currentTime - this.t0) * this.rate;
    return elapsed < 0
      ? this.from + (elapsed * this.countBpm) / 60
      : Math.min(beatAt(this.song.tempos, this.s0 + elapsed), this.end);
  }

  /** Clicks left before the music starts, or 0 once it has. */
  get countIn() {
    if (!this.playing) return 0;
    const left = this.t0 - this.ctx.currentTime;
    return left > 0 ? Math.ceil(left / this.clickSec - 0.02) : 0;
  }

  play() {
    if (this.playing) return;
    this.ctx ??= new AudioContext({ latencyHint: 'interactive' });
    this.ctx.resume();
    const range = this.loop ?? { start: 0, end: this.song.length };
    if (this.rest < range.start || this.rest >= range.end - 1e-3) this.rest = range.start;
    this.playing = true;
    this.#start(this.rest, this.ctx.currentTime + 0.1);
    this.timer = setInterval(() => this.#schedule(), TICK_MS);
  }

  pause() {
    if (!this.playing) return;
    this.rest = this.countIn ? this.from : this.position;
    this.playing = false;
    clearInterval(this.timer);
    this.out.disconnect(); // silences everything already queued
  }

  /** Apply a change that affects timing, resuming if the song was playing. */
  change(fn) {
    const was = this.playing;
    this.pause();
    fn();
    if (was) this.play();
  }

  seek(beat) {
    this.change(() => { this.rest = Math.max(0, Math.min(beat, this.song.length)); });
  }

  /** Sound one note on its own, for stepping through a song. */
  preview(written, seconds = 0.9) {
    this.ctx ??= new AudioContext({ latencyHint: 'interactive' });
    this.ctx.resume();
    this.previewOut?.disconnect();
    this.previewOut = this.ctx.createGain();
    this.previewOut.connect(this.ctx.destination);
    this.#horn(written - WRITTEN_OFFSET, this.ctx.currentTime + 0.02, seconds, this.previewOut);
  }

  #start(from, at) {
    const { tempos, melody, backing } = this.song;
    this.out = this.ctx.createGain();
    this.out.connect(this.ctx.destination);
    this.from = from;
    this.end = this.loop?.end ?? this.song.length;
    this.s0 = secondsAt(tempos, from);

    const bar = this.bars[barIndexAt(this.bars, from)];
    const bpm = tempos.findLast((t) => t.beat <= from + 1e-6).bpm;
    this.countBpm = bpm;
    this.clickSec = (bar.step * 60) / bpm / this.rate;
    const clicks = Math.max(1, Math.round(bar.length / bar.step));
    for (let i = 0; i < clicks; i++) this.#click(at + i * this.clickSec, i === 0);
    this.t0 = at + clicks * this.clickSec;

    const inRange = (n) => n[0] >= from - 1e-6 && n[0] < this.end - 1e-6;
    const beats = this.bars.flatMap((b) =>
      Array.from({ length: Math.round(b.length / b.step) }, (_, i) => [b.start + i * b.step, 0, i === 0]));
    this.queue = [
      ...melody.filter(inRange).map((n) => ['melody', ...n]),
      ...backing.filter(inRange).map((n) => ['backing', ...n]),
      ...beats.filter(inRange).map((n) => ['click', ...n]),
    ].sort((a, b) => a[1] - b[1]);
    this.next = 0;
  }

  #timeOf(beat) {
    return this.t0 + (secondsAt(this.song.tempos, beat) - this.s0) / this.rate;
  }

  #schedule() {
    const now = this.ctx.currentTime;
    while (this.next < this.queue.length) {
      const [kind, beat, length, value] = this.queue[this.next];
      const at = this.#timeOf(beat);
      if (at > now + LOOKAHEAD) break;
      this.next++;
      if (!this.mix[kind] || at < now - 0.05) continue;
      if (kind === 'click') { this.#click(at, value); continue; }
      const seconds = this.#timeOf(Math.min(beat + length, this.end)) - at;
      if (kind === 'melody') this.#horn(value - WRITTEN_OFFSET, at, seconds, this.out);
      else this.#pad(value, at, seconds);
    }
    const endAt = this.#timeOf(this.end);
    if (now < endAt) return;
    if (this.loop) {
      this.#start(this.loop.start, now + 0.05);
    } else {
      this.pause();
      this.rest = 0;
      this.onStop?.();
    }
  }

  #voice(type, pitch, at, seconds, peak, attack, out) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const end = at + Math.max(seconds * 0.94, 0.06);
    osc.type = type;
    osc.frequency.value = 440 * 2 ** ((pitch - 69) / 12);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(peak, at + attack);
    gain.gain.setValueAtTime(peak, Math.max(at + attack, end - 0.04));
    gain.gain.linearRampToValueAtTime(0, end + 0.02);
    osc.connect(gain).connect(out);
    osc.start(at);
    osc.stop(end + 0.03);
    return osc;
  }

  #horn(pitch, at, seconds, out) {
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(600, at);
    filter.frequency.linearRampToValueAtTime(2200, at + 0.06);
    filter.connect(out);
    this.#voice('sawtooth', pitch, at, seconds, 0.22, 0.025, filter);
  }

  #pad(pitch, at, seconds) {
    this.#voice('triangle', pitch, at, seconds, 0.05, 0.01, this.out);
  }

  #click(at, accent) {
    this.#voice('square', accent ? 88 : 81, at, 0.03, accent ? 0.09 : 0.05, 0.002, this.out);
  }
}
