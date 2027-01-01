// Built-in material: public-domain tunes and short original exercises only.
// Notes are written trumpet pitches as "name-octave:beats"; R is a rest.

const SEMITONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function parseNotes(text) {
  const notes = [];
  let beat = 0;
  for (const token of text.split(/[\s|]+/).filter(Boolean)) {
    const m = /^(?:R|([A-G])([#b]?)(\d)):([\d.]+)$/.exec(token);
    if (!m) throw new Error(`Bad note "${token}"`);
    const length = Number(m[4]);
    if (m[1]) {
      const accidental = { '#': 1, b: -1 }[m[2]] ?? 0;
      notes.push([beat, length, 12 * (Number(m[3]) + 1) + SEMITONES[m[1]] + accidental]);
    }
    beat += length;
  }
  return { notes, length: beat };
}

const song = (id, title, hint, bpm, [num, den], text) => ({
  id, title, hint,
  ...parseNotes(text),
  tempos: [{ beat: 0, bpm }],
  meters: [{ beat: 0, num, den }],
});

const TWINKLE = 'C4:1 C4:1 G4:1 G4:1 | A4:1 A4:1 G4:2 | F4:1 F4:1 E4:1 E4:1 | D4:1 D4:1 C4:2 |';
const TWINKLE_MIDDLE = 'G4:1 G4:1 F4:1 F4:1 | E4:1 E4:1 D4:2 |';
const ODE_END = 'E4:1 E4:1 F4:1 G4:1 | G4:1 F4:1 E4:1 D4:1 | C4:1 C4:1 D4:1 E4:1 | D4:1.5 C4:0.5 C4:2 |';

export const STARTERS = [
  song('hot-cross-buns', 'Hot Cross Buns', 'Three notes', 80, [4, 4], `
    E4:1 D4:1 C4:2 | E4:1 D4:1 C4:2 |
    C4:0.5 C4:0.5 C4:0.5 C4:0.5 D4:0.5 D4:0.5 D4:0.5 D4:0.5 | E4:1 D4:1 C4:2`),
  song('mary', 'Mary Had a Little Lamb', 'Four notes', 88, [4, 4], `
    E4:1 D4:1 C4:1 D4:1 | E4:1 E4:1 E4:2 | D4:1 D4:1 D4:2 | E4:1 G4:1 G4:2 |
    E4:1 D4:1 C4:1 D4:1 | E4:1 E4:1 E4:1 E4:1 | D4:1 D4:1 E4:1 D4:1 | C4:4`),
  song('twinkle', 'Twinkle, Twinkle, Little Star', 'Six notes', 88, [4, 4],
    `${TWINKLE} ${TWINKLE_MIDDLE} ${TWINKLE_MIDDLE} ${TWINKLE}`),
  song('ode-to-joy', 'Ode to Joy', 'Smooth steps', 96, [4, 4], `
    E4:1 E4:1 F4:1 G4:1 | G4:1 F4:1 E4:1 D4:1 | C4:1 C4:1 D4:1 E4:1 | E4:1.5 D4:0.5 D4:2 |
    ${ODE_END}
    D4:1 D4:1 E4:1 C4:1 | D4:1 E4:0.5 F4:0.5 E4:1 C4:1 | D4:1 E4:0.5 F4:0.5 E4:1 D4:1 | C4:1 D4:1 G3:2 |
    ${ODE_END}`),
  song('saints', 'When the Saints Go Marching In', 'Count the rests', 120, [4, 4], `
    R:1 C4:1 E4:1 F4:1 | G4:4 | R:1 C4:1 E4:1 F4:1 | G4:4 |
    R:1 C4:1 E4:1 F4:1 | G4:2 E4:2 | C4:2 E4:2 | D4:4 |
    R:1 E4:1 E4:1 D4:1 | C4:3 C4:1 | E4:2 G4:2 | G4:1 F4:3 |
    R:2 E4:1 F4:1 | G4:2 E4:2 | C4:2 D4:2 | C4:4`),
  song('amazing-grace', 'Amazing Grace', 'Long breaths, up to high C', 76, [3, 4], `
    R:2 C4:1 | F4:2 A4:0.5 F4:0.5 | A4:2 G4:1 | F4:2 D4:1 | C4:2 C4:1 |
    F4:2 A4:0.5 F4:0.5 | A4:2 G4:1 | C5:5 A4:1 |
    C5:2 A4:0.5 F4:0.5 | A4:2 G4:1 | F4:2 D4:1 | C4:2 C4:1 |
    F4:2 A4:0.5 F4:0.5 | A4:2 G4:1 | F4:3`),
];

export const EXERCISES = [
  song('long-notes', 'Long, steady notes', 'For slow ballads', 60, [4, 4], `
    G4:4 | R:4 | F4:4 | R:4 | E4:4 | R:4 | D4:4 | R:4 | C4:4 | R:4 | D4:2 E4:2 | F4:2 G4:2 | G4:4`),
  song('minor-groove', 'Five-note minor pattern', 'For jazz-funk tunes', 92, [4, 4], `
    G4:2 R:2 | Bb4:2 R:2 | C5:2 R:2 | D5:2 R:2 |
    G4:1 Bb4:1 C5:2 | D5:1 C5:1 Bb4:2 | C5:1 Bb4:1 G4:2 | F4:1 F4:1 G4:2`),
  song('count-five', 'Counting in five', 'Feel 3 beats, then 2', 100, [5, 4], `
    G4:3 G4:2 | G4:3 G4:2 | A4:3 F4:2 | G4:3 R:2 |
    G4:1 A4:1 Bb4:1 A4:2 | G4:1 F4:1 E4:1 F4:2 | G4:1 A4:1 Bb4:1 A4:2 | G4:5`),
];

// Still in copyright, so the app holds only the titles and a link to a
// trumpet lesson on YouTube. The player's phone makes its own copy of the notes.
export const GOALS = [
  { slot: 'goal-loved', title: 'You Have Been Loved', artist: 'George Michael', video: 'HgDpw4YlN4Y' },
  { slot: 'goal-cantaloupe', title: 'Cantaloupe Island', artist: 'Herbie Hancock', video: 'Mfq9AsirsJE' },
  { slot: 'goal-take-five', title: 'Take Five', artist: 'Dave Brubeck', video: 'M2FMfEiZOM4', beats: 5 },
];
