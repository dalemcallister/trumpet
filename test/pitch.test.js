import test from 'node:test';
import assert from 'node:assert/strict';
import { detectPitch, loudness, toNotes } from '../app/src/main/assets/www/js/pitch.js';
import { traceTune, agreement } from '../app/src/main/assets/www/js/melody.js';
import { videoId } from '../app/src/main/assets/www/js/youtube.js';

const RATE = 48000;

/** Brass-like tone for [[start, seconds, pitch or t => pitch]], read the way the app does. */
function hear(notes, { sharp = 0, noise = 0.003, volume = 1 } = {}) {
  const end = Math.max(...notes.map((n) => n[0] + n[1])) + 0.2;
  const sound = new Float32Array(end * RATE).map(() => (Math.random() - 0.5) * noise);
  for (const [start, seconds, pitch] of notes) {
    let phase = 0;
    for (let i = 0; i < seconds * RATE; i++) {
      const t = i / RATE;
      const p = (typeof pitch === 'function' ? pitch(t) : pitch) + sharp;
      phase += (2 * Math.PI * 440 * 2 ** ((p - 69) / 12)) / RATE;
      const shape = Math.min(1, t / 0.03, (seconds - t) / 0.04);
      for (let h = 1; h <= 6; h++) sound[Math.floor(start * RATE) + i] += (0.1 * volume * shape * Math.sin(h * phase)) / h;
    }
  }
  const readings = [];
  for (let at = 0; at + 2048 < sound.length; at += RATE * 0.015) {
    const block = sound.subarray(at, at + 2048);
    const level = loudness(block);
    readings.push({ t: at / RATE, level, pitch: detectPitch(block, RATE) });
  }
  return toNotes(readings);
}

test('hears every semitone of the trumpet range', () => {
  const scale = Array.from({ length: 31 }, (_, i) => [i * 0.3, 0.28, 52 + i]);
  assert.deepEqual(hear(scale).map((n) => n[2]), scale.map((n) => n[2]));
});

test('keeps timing, repeated notes and rests', () => {
  const tune = [[0, 0.5, 65], [0.5, 0.5, 65], [1, 0.25, 67], [2, 1, 70]];
  const got = hear(tune);
  assert.deepEqual(got.map((n) => n[2]), [65, 65, 67, 70]);
  tune.forEach((n, i) => assert.ok(Math.abs(got[i][0] - n[0]) < 0.06, `start of note ${i}`));
});

test('allows for a recording that is out of tune', () => {
  assert.deepEqual(hear([[0, 0.4, 60], [0.4, 0.4, 62], [0.8, 0.4, 64]], { sharp: 0.45 }).map((n) => n[2]), [60, 62, 64]);
});

test('hears very quiet sound', () => {
  assert.deepEqual(hear([[0, 0.4, 60], [0.4, 0.4, 67]], { volume: 0.02, noise: 0.0001 }).map((n) => n[2]), [60, 67]);
});

test('ignores fast slides and noise', () => {
  const voice = (t) => 52 + ((20 * t) % 10);
  assert.deepEqual(hear([[0, 1.5, voice], [2, 0.5, 65]]).map((n) => n[2]), [65]);
  assert.deepEqual(hear([[0, 0.01, 60]], { noise: 0.1 }), []);
});

test('finds the video in the links YouTube gives out', () => {
  for (const url of ['https://youtu.be/abcdefghi_1?si=x', 'https://www.youtube.com/watch?app=m&v=abcdefghi_1&t=3',
    'Look https://youtube.com/shorts/abcdefghi_1?feature=share', 'https://m.youtube.com/watch?v=abcdefghi_1']) {
    assert.equal(videoId(url), 'abcdefghi_1', url);
  }
  assert.equal(videoId('take five'), null);
  assert.equal(videoId('https://example.com/watch?v=abcdefghi_1'), null);
});

/** Model-like rows for [[first frame, frames, pitch, strength]], at 100 frames a second. */
function rows(length, notes) {
  const make = () => Array.from({ length }, () => new Array(88).fill(0));
  const [frames, onsets] = [make(), make()];
  for (const [start, count, pitch, strength] of notes) {
    onsets[start][pitch - 21] = strength;
    for (let t = start; t < start + count; t++) frames[t][pitch - 21] = strength;
  }
  return [frames, onsets, frames.map((_, t) => t / 100)];
}

test('follows the tune over a quieter accompaniment, with rests and repeats', () => {
  const tune = [[10, 40, 65, 0.9], [50, 40, 65, 0.9], [90, 30, 69, 0.9], [150, 40, 72, 0.9]];
  const band = [[10, 110, 53, 0.5], [10, 110, 57, 0.5]];
  const got = traceTune(...rows(200, [...band, ...tune]));
  assert.deepEqual(got.map((n) => [Math.round(n[0] * 100), n[2]]), [[10, 65], [50, 65], [90, 69], [150, 72]]);
  assert.deepEqual(traceTune(...rows(100, [])), []);
});

test('agreement measures shared pitch and time', () => {
  assert.equal(agreement([[0, 2, 60]], [[1, 2, 60]]), 0.5);
  assert.equal(agreement([[0, 2, 60]], [[0, 2, 62]]), 0);
});
