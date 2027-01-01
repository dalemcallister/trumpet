// Turns a recording into notes, entirely on the phone.

import { detectPitch, loudness, toNotes } from './pitch.js';
import { traceTune, agreement } from './melody.js';
import { trumpetTune, covers, SPARSE } from './trumpet.js';

// Fixed by the Basic Pitch model: two-second windows that overlap, whose edge frames are dropped.
const RATE = 22050;
const WINDOW = 43844;
const EDGE = 15;
const FRAME = 256;
const HOP = WINDOW - 2 * EDGE * FRAME;
export const TRUMPET = 'Trumpet only';
const TOO_QUIET = 0.001;

let ready;
/** The models are large, so they load on first use. */
const loadModel = () => (ready ??= (async () => {
  await new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'vendor/tf.min.js';
    script.onload = resolve;
    script.onerror = () => reject(new Error('The note model did not load.'));
    document.head.append(script);
  });
  const [notes, trumpet] = await Promise.all([
    window.tf.loadGraphModel('vendor/basic-pitch/model.json'),
    fetch('js/trumpet-model.json').then((r) => r.json()),
  ]);
  return { notes, trumpet };
})().catch((e) => { ready = null; throw e; }));

async function resample(samples, rate) {
  const ctx = new OfflineAudioContext(1, Math.ceil((samples.length * RATE) / rate), RATE);
  const buffer = ctx.createBuffer(1, samples.length, rate);
  buffer.copyToChannel(samples, 0);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(ctx.destination);
  source.start();
  return (await ctx.startRendering()).getChannelData(0);
}

/** Pitch readings that suit one instrument on its own. */
async function followOne(samples, rate) {
  const size = 2048;
  const readings = [];
  let count = 0;
  for (let at = 0; at + size < samples.length; at += rate * 0.015) {
    const block = samples.subarray(at, at + size);
    readings.push({ t: (at + size / 2) / rate, pitch: detectPitch(block, rate), level: loudness(block) });
    if (++count % 100 === 0) await new Promise((r) => setTimeout(r)); // let the screen update
  }
  return toNotes(readings);
}

/**
 * Notes heard in a recording, as parts to choose from with the likeliest first:
 * [{ name, notes: [[start, seconds, MIDI number]] }]. Empty if nothing was clear.
 * The first is named TRUMPET unless little or no trumpet was heard.
 */
export async function transcribe({ samples, rate }, onProgress) {
  const peak = samples.reduce((top, s) => Math.max(top, Math.abs(s)), 0);
  if (peak < TOO_QUIET) return [];
  const even = samples.map((s) => (s * 0.9) / peak);
  const model = await loadModel();
  const sound = await resample(even, rate);

  const frames = [];
  const onsets = [];
  const times = [];
  const { tf } = window;
  for (let start = 0; start < sound.length; start += HOP) {
    onProgress((0.9 * start) / sound.length);
    const input = new Float32Array(WINDOW);
    const lead = EDGE * FRAME;
    input.set(sound.subarray(Math.max(0, start - lead), start - lead + WINDOW), Math.max(0, lead - start));
    const x = tf.tensor3d(input, [1, WINDOW, 1]);
    const out = model.notes.execute(x, ['Identity_1', 'Identity_2']);
    const [[f], [o]] = await Promise.all(out.map((t) => t.array()));
    tf.dispose([x, ...out]);
    for (let k = EDGE; k < f.length - EDGE; k++) {
      const at = start + (k - EDGE) * FRAME;
      if (at >= Math.min(sound.length, start + HOP)) break;
      frames.push(f[k]);
      onsets.push(o[k]);
      times.push(at / RATE);
    }
  }

  const tune = traceTune(frames, onsets, times);
  const one = await followOne(even, rate);
  let trumpet = await trumpetTune(model.trumpet, sound, frames, onsets, times);
  // With nothing else playing, the one-instrument reading times repeated notes better.
  const alone = agreement(tune, one) > 0.75;
  if (alone && agreement(one, trumpet) > 0.5) trumpet = one;
  const lead = { name: TRUMPET, notes: trumpet };
  const main = { name: 'Main tune', notes: tune };
  const parts = [
    ...(covers(trumpet, times) < SPARSE ? [main, lead] : [lead, main]),
    { name: 'One instrument alone', notes: one },
    { name: 'Higher notes', notes: traceTune(frames, onsets, times, { higher: 0.04 }) },
  ];
  return parts.filter((p) => p.notes.length > 2).map(({ name, notes }) => {
    const first = notes[0][0];
    return { name, notes: notes.map(([s, l, n]) => [s - first, l, n]) };
  });
}
