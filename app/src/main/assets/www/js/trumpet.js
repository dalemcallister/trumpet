// Judges which of the sounding pitches come from a trumpet, by tone colour.
// A small network looks at each pitch's overtones over about half a second: a trumpet's are
// strong and held, a piano's or guitar's fade, and other wind instruments balance them differently.
// It was trained on real players and sampled bands, both clean and as a phone hears a speaker; `tools/trumpet-model` has the recipe.

import { traceTune } from './melody.js';

const SIZE = 2048; // samples per spectrum, at 22,050 a second
const STEP = 256;
const RATE = 22050;
const FIRST = 21; // MIDI number of the note model's first pitch
const LOW = 52;
const HIGH = 84;
const OVERTONES = 10;
const BETWEEN = 5; // points between overtones, which show how clean the tone is
const WHEN = [-24, -8, 0, 8, 24]; // rows before and after the moment being judged
const LENIENT = 0.25; // below 1, this favours finding quiet trumpet notes...
const SURE = 0.25; // ...and whole notes that average less than this are then dropped
const HEARD = 0.15; // pitches weaker than this are not worth judging
export const SPARSE = 0.25; // a tune filling less of the recording than this has probably been missed
const HOPELESS = -0.85; // scores, before squashing to 0-1: below this there is no trumpet...
const CONFIDENT = 1.7; // ...and this is a typical score when one is clearly heard
const BOOST = 3;

const WINDOW = Float64Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));

/** Log size of each frequency in `samples` from `at`, which may run past either end. */
export function spectrum(samples, at) {
  const re = new Float64Array(SIZE);
  const im = new Float64Array(SIZE);
  for (let i = 0, j = 0; i < SIZE; i++) {
    re[j] = (samples[at + i] ?? 0) * WINDOW[i];
    let bit = SIZE >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
  }
  for (let half = 1; half < SIZE; half *= 2) {
    for (let k = 0; k < half; k++) {
      const c = Math.cos((Math.PI * k) / half);
      const s = -Math.sin((Math.PI * k) / half);
      for (let a = k; a < SIZE; a += half * 2) {
        const b = a + half;
        const x = re[b] * c - im[b] * s;
        const y = re[b] * s + im[b] * c;
        re[b] = re[a] - x;
        im[b] = im[a] - y;
        re[a] += x;
        im[a] += y;
      }
    }
  }
  return Float32Array.from({ length: SIZE / 2 + 1 }, (_, i) => Math.log(Math.hypot(re[i], im[i]) + 1e-3));
}

/** Where to read each overtone and gap of a pitch: [first, last] positions in a spectrum. */
const PLACES = Array.from({ length: HIGH - LOW + 1 }, (_, p) => {
  const base = (440 * 2 ** ((p + LOW - 69) / 12) * SIZE) / RATE;
  return Array.from({ length: OVERTONES + BETWEEN }, (_, k) => {
    const centre = k < OVERTONES ? base * (k + 1) : base * (k - OVERTONES + 1.5);
    const reach = k < OVERTONES ? Math.max(1, centre * 0.02) : 1;
    return [Math.round(centre - reach), Math.round(centre + reach)];
  });
});

/** The recording's own average colour, smoothed, so a small speaker or a room can be allowed for. */
export function colour(spectra) {
  const sums = new Float64Array(SIZE / 2 + 2);
  for (let i = 0; i <= SIZE / 2; i++) {
    let sum = 0;
    for (const s of spectra) sum += s[i];
    sums[i + 1] = sums[i] + sum / spectra.length;
  }
  return Float32Array.from({ length: SIZE / 2 + 1 }, (_, i) => {
    const reach = Math.max(4, Math.floor(i * 0.3));
    const a = Math.max(0, i - reach);
    const b = Math.min(SIZE / 2 + 1, i + reach + 1);
    return (sums[b] - sums[a]) / (b - a);
  });
}

function tone(spectrum, p) {
  return PLACES[p].map(([a, b]) => {
    if (a > SIZE / 2) return -7;
    let top = -Infinity;
    for (let i = a; i <= b && i <= SIZE / 2; i++) top = Math.max(top, spectrum[i]);
    return top;
  });
}

const within = (x, low, high) => Math.min(high, Math.max(low, x));

/** The network's inputs for one pitch at one moment. `plain` is `spectra` less `colour(spectra)`. */
export function features(spectra, plain, frames, onsets, t, p) {
  const loudest = Math.max(...tone(spectra[t], p).slice(0, OVERTONES));
  const pitch = p + LOW - FIRST;
  const out = [];
  for (const d of WHEN) {
    const row = frames[t + d];
    const count = OVERTONES + BETWEEN;
    if (!row) {
      out.push(...Array(count).fill(-7 / 3), 0, 0, ...Array(count).fill(-4 / 3));
      continue;
    }
    for (const level of tone(spectra[t + d], p)) out.push(within(level - loudest, -7, 3) / 3);
    out.push(row[pitch], onsets[t + d][pitch]);
    for (const level of tone(plain[t + d], p)) out.push(within(level, -4, 6) / 3);
  }
  out.push((p + LOW - 68) / 12);
  return out;
}

/** Above 0 means more likely a trumpet than not. */
function judge(layers, input) {
  let values = input;
  layers.forEach(({ weights, bias }, i) => {
    values = bias.map((b, j) => {
      let sum = b;
      for (let k = 0; k < values.length; k++) sum += values[k] * weights[k][j];
      return i < layers.length - 1 ? Math.max(0, sum) : sum;
    });
  });
  return values[0];
}

/**
 * The trumpet's notes, as [[start, seconds, MIDI number]], from the note model's output and
 * the same sound at 22,050 samples a second.
 */
export async function trumpetTune(layers, samples, frames, onsets, times) {
  const spectra = [];
  for (let t = 0; t < frames.length; t++) {
    spectra.push(spectrum(samples, t * STEP - SIZE / 2));
    if (t % 100 === 99) await new Promise((r) => setTimeout(r)); // let the screen update
  }
  const usual = colour(spectra);
  const plain = spectra.map((s) => s.map((v, i) => v - usual[i]));
  const scores = frames.map(() => new Float32Array(88).fill(-Infinity));
  for (let t = 0; t < frames.length; t++) {
    for (let p = 0; p <= HIGH - LOW; p++) {
      const pitch = p + LOW - FIRST;
      if (frames[t][pitch] > HEARD) scores[t][pitch] = judge(layers, features(spectra, plain, frames, onsets, t, p));
    }
    if (t % 50 === 49) await new Promise((r) => setTimeout(r));
  }
  const notes = choose(scores, onsets, times, 0);
  if (covers(notes, times) >= SPARSE) return notes;
  // A player or a speaker unlike the ones it learned from scores low throughout, so judge the
  // pitches against the best of this recording instead.
  const best = scores.map((row) => Math.max(...row)).sort((a, b) => b - a)[Math.floor(scores.length * 0.2)];
  return best < HOPELESS ? notes : choose(scores, onsets, times, Math.min(BOOST, Math.max(0, CONFIDENT - best)));
}

/** How much of the recording the notes fill, from 0 to 1. */
export const covers = (notes, times) => notes.reduce((sum, [, length]) => sum + length, 0) / (times.at(-1) || 1);

function choose(scores, onsets, times, boost) {
  const sure = scores.map((row) => row.map((v) => 1 / (1 + Math.exp(-v - boost))));
  const shown = sure.map((row) => row.map((v) => v ** LENIENT));
  const starts = shown.map((row, t) => row.map((v, p) => v * onsets[t][p]));
  return traceTune(shown, starts, times).filter(([start, length, pitch]) => {
    const rows = sure.filter((_, t) => times[t] >= start && times[t] < start + length);
    return rows.reduce((sum, row) => sum + row[pitch - FIRST], 0) / rows.length > SURE;
  });
}
