import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../app/src/main/assets/www/js/theory.js';
import { secondsAt, beatAt, barsOf, barIndexAt } from '../app/src/main/assets/www/js/timing.js';
import { parseMidi, toMelody, guessMelody } from '../app/src/main/assets/www/js/midi.js';
import { STARTERS, EXERCISES } from '../app/src/main/assets/www/js/songs.js';

test('fingerings match the standard chart', () => {
  const chart = { 54: '123', 55: '13', 60: '', 62: '13', 64: '12', 65: '1', 67: '', 68: '23', 69: '12', 70: '1',
    71: '2', 72: '', 73: '12', 74: '1', 75: '2', 76: '', 77: '1', 78: '2', 79: '', 80: '23', 84: '' };
  for (const [n, f] of Object.entries(chart)) assert.equal(T.fingering(Number(n)), f, `note ${n}`);
  assert.equal(T.fingering(53), null);
  assert.equal(T.fingering(85), null);
  assert.equal(T.fingeringLabel(69), '1-2');
  assert.equal(T.fingeringLabel(60), 'Open');
});

test('the tapping grid holds each note once, under its own fingering', () => {
  const grid = T.notesByFingering();
  const all = grid.flatMap(([, notes]) => notes).sort((a, b) => a - b);
  assert.deepEqual(all, Array.from({ length: 28 }, (_, i) => 54 + i));
  for (const [valves, notes] of grid) for (const n of notes) assert.equal(T.fingering(n), valves);
});

test('notes sharing a fingering and neighbouring in pitch get different air levels', () => {
  const open = [60, 67, 72, 76, 79, 84];
  assert.deepEqual(open.map(T.airLevel), [1, 2, 3, 4, 5, 6]);
});

test('fitShift prefers staying put, then octaves, then any key', () => {
  assert.equal(T.fitShift([60, 67]), 0);
  assert.equal(T.fitShift([76, 79]), -12);
  assert.equal(T.fitShift([60, 76]), -2);
});

test('tempo map converts both ways across a change', () => {
  const tempos = [{ beat: 0, bpm: 60 }, { beat: 4, bpm: 120 }];
  assert.equal(secondsAt(tempos, 6), 5);
  for (const b of [0, 3, 4, 9]) assert.ok(Math.abs(beatAt(tempos, secondsAt(tempos, b)) - b) < 1e-9);
  assert.equal(beatAt(tempos, -2), -2);
});

test('bars follow meter changes', () => {
  const bars = barsOf([{ beat: 0, num: 5, den: 4 }, { beat: 10, num: 6, den: 8 }], 16);
  assert.deepEqual(bars.map((b) => b.start), [0, 5, 10, 13]);
  assert.equal(bars[2].step, 0.5);
  assert.equal(barIndexAt(bars, 9.9), 1);
});

test('built-in songs fill whole bars and stay in the easy range', () => {
  for (const s of [...STARTERS, ...EXERCISES]) {
    const { num, den } = s.meters[0];
    assert.equal(s.length % ((num * 4) / den), 0, s.title);
    for (const [, , n] of s.notes) assert.ok(n >= 55 && n <= T.EASY_HIGH, s.title);
  }
});

const chunk = (tag, bytes) => [...Buffer.from(tag), 0, 0, bytes.length >> 8, bytes.length & 255, ...bytes];
const midi = (format, ...tracks) =>
  new Uint8Array([...chunk('MThd', [0, format, 0, tracks.length, 0, 96]), ...tracks.flatMap((t) => chunk('MTrk', t))]).buffer;
const END = [0, 0xff, 0x2f, 0];

test('reads tempo, meter, names, running status and drops drums', () => {
  const song = parseMidi(midi(1,
    [0, 0xff, 3, 4, ...Buffer.from('Tune'), 0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20, 0, 0xff, 0x58, 4, 5, 2, 24, 8, ...END],
    [0, 0xff, 3, 6, ...Buffer.from('Melody'), 0, 0x90, 60, 90, 96, 60, 0, 0, 62, 90, 0x81, 0x40, 62, 0, ...END],
    [0, 0x99, 36, 90, 96, 0x89, 36, 0, ...END]));
  assert.equal(song.title, 'Tune');
  assert.deepEqual(song.meters, [{ beat: 0, num: 5, den: 4 }]);
  assert.equal(song.tempos[0].bpm, 120);
  assert.deepEqual(song.parts, [{ name: 'Melody (Piano)', program: 0, notes: [[0, 1, 60], [1, 2, 62]] }]);
});

test('rejects files that are not MIDI', () => {
  assert.throws(() => parseMidi(new Uint8Array(40).buffer), /not a MIDI file/);
  assert.throws(() => parseMidi(midi(1, [...END])), /No notes/);
});

test('melody is one note at a time and prefers the named part', () => {
  assert.deepEqual(toMelody([[0, 4, 60], [0, 1, 64], [2, 1, 62]]), [[0, 1, 64], [2, 1, 62]]);
  const line = Array.from({ length: 20 }, (_, i) => [i, 1, 65]);
  assert.equal(guessMelody([{ name: '', program: 0, notes: line }, { name: '', program: 65, notes: line }]), 1);
  assert.equal(guessMelody([{ name: 'Bass', notes: line }, { name: 'Lead Vocal', notes: line }]), 1);
});
