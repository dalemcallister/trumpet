// Pitches are MIDI numbers. "Written" is what a B-flat trumpet player reads and
// fingers; "concert" is what sounds, two semitones lower.
export const WRITTEN_OFFSET = 2;
export const LOWEST = 54; // written F#3
export const HIGHEST = 84; // written C6

// A range a near-beginner can reach: written A3 to D5.
export const EASY_LOW = 57;
export const EASY_HIGH = 74;

const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

// Standard fingerings from written F#3 upwards, one per semitone.
const FINGERINGS = [
  '123', '13', '23', '12', '1', '2', '',       // F#3 - C4
  '123', '13', '23', '12', '1', '2', '',       // C#4 - G4
  '23', '12', '1', '2', '',                    // Ab4 - C5
  '12', '1', '2', '',                          // C#5 - E5
  '1', '2', '',                                // F5  - G5
  '23', '12', '1', '2', '',                    // Ab5 - C6
];

export const noteName = (written) => NAMES[((written % 12) + 12) % 12];

/** Valves to press, e.g. '12'; '' is open; null is off the instrument. */
export const fingering = (written) => FINGERINGS[written - LOWEST] ?? null;

export function fingeringLabel(written) {
  const f = fingering(written);
  if (f === null) return '—';
  return f === '' ? 'Open' : f.split('').join('-');
}

/** 1 (slow air, relaxed lips) to 6 (fast air). Separates notes sharing a fingering. */
export function airLevel(written) {
  return [60, 67, 72, 76, 79].filter((top) => written > top).length + 1;
}

/** Notes up to written A5 grouped by fingering, each group low to high: [['', [60, 67, ...]], ...]. */
export function notesByFingering() {
  return ['', '2', '1', '12', '23', '13', '123'].map((valves) =>
    [valves, FINGERINGS.flatMap((f, i) => (f === valves && i + LOWEST <= 81 ? [i + LOWEST] : []))]);
}

/** Semitones to move a melody so it sits in an easy range. Whole octaves keep the key. */
export function fitShift(written, low = EASY_LOW, high = EASY_HIGH) {
  if (!written.length) return 0;
  const shifts = [0, 12, -12, 24, -24, 36, -36];
  for (let s = 1; s < 12; s++) shifts.push(-s, s);
  for (let s = 13; s < 36; s++) if (s % 12) shifts.push(-s, s);
  let best = 0;
  let bestMisses = Infinity;
  for (const s of shifts) {
    const misses = written.filter((n) => n + s < low || n + s > high).length;
    if (misses < bestMisses) [best, bestMisses] = [s, misses];
    if (!misses) break;
  }
  return best;
}
