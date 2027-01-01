// Follows the tune through a recording of anything, from a lone trumpet to a full band.
// Input is the note model's output: for each moment, how strongly each pitch is sounding
// and how strongly it is just starting.

const FIRST = 21; // MIDI number of the model's first pitch
const LOW = 52; // the trumpet's sounding range, and the range worth searching for a tune
const HIGH = 82;
const SILENCE = 0.3; // a pitch weaker than this loses to silence
const CHANGE = 0.55; // cost of moving to another pitch, so brief flickers are ignored
const LEAP = 0.035; // extra cost per semitone moved
const HIGHER = 0.01; // tunes usually sit above their accompaniment
const ONSET = 0.7; // a repeated note needs a clear new attack; vibrato and drums give weaker ones
const SHORTEST = 0.09; // seconds

/**
 * The single most convincing line, as notes [[start, seconds, MIDI number]].
 * `frames` and `onsets` are arrays of 88-long rows; `times` gives each row's second.
 */
export function traceTune(frames, onsets, times, { higher = HIGHER } = {}) {
  const count = HIGH - LOW + 2; // every pitch, then silence
  const rest = count - 1;
  const from = frames.map(() => new Uint8Array(count));
  let best = new Float64Array(count);
  frames.forEach((row, t) => {
    const now = new Float64Array(count);
    for (let to = 0; to < count; to++) {
      let top = best[to];
      let source = to;
      for (let p = 0; p < count; p++) {
        if (p === to) continue;
        const cost = p === rest || to === rest ? CHANGE / 2 : CHANGE + LEAP * Math.min(Math.abs(p - to), 12);
        if (best[p] - cost > top) [top, source] = [best[p] - cost, p];
      }
      const pitch = LOW + to;
      from[t][to] = source;
      now[to] = top + (to === rest ? SILENCE : row[pitch - FIRST] * (1 + higher * to) + 0.5 * onsets[t][pitch - FIRST]);
    }
    best = now;
  });

  const path = new Array(frames.length);
  let at = best.indexOf(Math.max(...best));
  for (let t = frames.length - 1; t >= 0; t--) {
    path[t] = at;
    at = from[t][at];
  }

  const notes = [];
  let open = null;
  const close = (t) => {
    if (open && t - open[0] >= SHORTEST) notes.push([open[0], t - open[0], open[2]]);
    open = null;
  };
  path.forEach((p, t) => {
    const pitch = LOW + p;
    const on = (i) => onsets[i]?.[pitch - FIRST] ?? 0;
    // The same pitch again: a fresh peak of "just starting" inside a held note.
    const again = open && p !== rest && on(t) > ONSET && on(t) >= on(t - 1) && on(t) > on(t + 1)
      && times[t] - open[0] > SHORTEST;
    if (!open || open[2] !== pitch || again) close(times[t]);
    if (!open && p !== rest) open = [times[t], 0, pitch];
  });
  close(times.at(-1));
  return notes;
}

/** How much of `tune` (0 to 1) is also in `single`, at the same pitch and time. */
export function agreement(tune, single) {
  let total = 0;
  let shared = 0;
  for (const [start, length, pitch] of tune) {
    total += length;
    for (const [s, l, p] of single) {
      if (p === pitch) shared += Math.max(0, Math.min(start + length, s + l) - Math.max(start, s));
    }
  }
  return total ? shared / total : 0;
}
