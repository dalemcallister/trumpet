import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spectrum, colour, features, trumpetTune } from '../app/src/main/assets/www/js/trumpet.js';

const layers = JSON.parse(readFileSync(new URL('../app/src/main/assets/www/js/trumpet-model.json', import.meta.url)));
const RATE = 22050;

/** One held concert A4 with the given overtone levels, and matching note-model rows. */
function hold(overtones, fade) {
  const samples = Float32Array.from({ length: RATE * 2 }, (_, i) => {
    const t = i / RATE;
    return 0.2 * Math.exp(-fade * t) * overtones.reduce((sum, a, k) => sum + a * Math.sin(2 * Math.PI * 440 * (k + 1) * t), 0);
  });
  const rows = Math.floor(samples.length / 256);
  const make = (f) => Array.from({ length: rows }, (_, t) => Float32Array.from({ length: 88 }, (_, p) => (p === 48 ? f(t) : 0)));
  return [samples, make(() => 0.8), make((t) => (t < 2 ? 0.9 : 0)), Array.from({ length: rows }, (_, t) => (t * 256) / RATE)];
}

const colourless = (spectra) => {
  const usual = colour(spectra);
  return spectra.map((s) => s.map((v, i) => v - usual[i]));
};

test('spectrum peaks at the pitch being played', () => {
  const [samples] = hold([1], 0);
  const s = spectrum(samples, 4000);
  assert.ok(Math.abs(s.indexOf(Math.max(...s)) - (440 * 2048) / RATE) < 1);
});

test('the network takes exactly the features it is given', () => {
  const [samples, frames, onsets] = hold([1], 0);
  const spectra = frames.map((_, t) => spectrum(samples, t * 256 - 1024));
  assert.equal(features(spectra, colourless(spectra), frames, onsets, 50, 17).length, layers[0].weights.length);
});

test('a dull sound that dies away is not taken for a trumpet', async () => {
  const [samples, ...rest] = hold([1, 0.2, 0.05], 4);
  assert.deepEqual(await trumpetTune(layers, samples, ...rest), []);
});
