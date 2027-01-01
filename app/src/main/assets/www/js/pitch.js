// Finds the pitch of one instrument playing one note at a time.

const LOW_HZ = 130;
const HIGH_HZ = 1200;
const THRESHOLD = 0.15;

/** Pitch of a block of samples as a fractional MIDI number, or null if there is no clear note (YIN). */
export function detectPitch(samples, sampleRate) {
  const maxLag = Math.floor(sampleRate / LOW_HZ);
  const minLag = Math.floor(sampleRate / HIGH_HZ);
  const window = samples.length - maxLag;
  const diff = new Float32Array(maxLag + 1);
  let sum = 0;
  let found = 0;
  for (let lag = 1; lag <= maxLag; lag++) {
    let d = 0;
    for (let i = 0; i < window; i++) {
      const delta = samples[i] - samples[i + lag];
      d += delta * delta;
    }
    sum += d;
    diff[lag] = sum ? (d * lag) / sum : 1;
    // Take the first dip that is deep enough, at its lowest point.
    if (lag > minLag && diff[lag - 1] < THRESHOLD && diff[lag] >= diff[lag - 1]) {
      found = lag - 1;
      break;
    }
  }
  if (found < minLag || !found) return null;
  const [a, b, c] = [diff[found - 1], diff[found], diff[found + 1]];
  const bend = a - 2 * b + c;
  const lag = found + (bend > 0 ? (a - c) / (2 * bend) : 0);
  return 69 + 12 * Math.log2(sampleRate / lag / 440);
}

export function loudness(samples) {
  let sum = 0;
  for (const s of samples) sum += s * s;
  return Math.sqrt(sum / samples.length);
}

const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];

const MIN_NOTE = 0.09; // seconds
const MAX_GAP = 0.05;
const MAX_WOBBLE = 0.3; // semitones, enough for vibrato

/**
 * Turn readings [{ t, pitch, level }] into notes [[start, seconds, MIDI number]].
 * Drops slides and blips, which removes some speech but not all, and splits repeated notes where the sound dips.
 */
export function toNotes(readings) {
  const heard = readings.filter((r) => r.pitch !== null);
  if (!heard.length) return [];

  // Recordings are often slightly sharp or flat overall; measure against their own tuning.
  let x = 0;
  let y = 0;
  for (const { pitch } of heard) {
    x += Math.cos(2 * Math.PI * pitch);
    y += Math.sin(2 * Math.PI * pitch);
  }
  const tuning = Math.atan2(y, x) / (2 * Math.PI);

  const runs = [];
  let run = null;
  heard.forEach((r, i) => {
    const near = heard.slice(Math.max(0, i - 2), i + 3).filter((n) => Math.abs(n.t - r.t) < MAX_GAP);
    const note = Math.round(median(near.map((n) => n.pitch)) - tuning);
    const again = run && run.dip < run.peak * 0.5 && r.level > run.dip * 1.7;
    if (!run || run.note !== note || r.t - run.end > MAX_GAP || again) {
      run = { note, start: r.t, end: r.t, peak: r.level, dip: r.level, pitches: [] };
      runs.push(run);
    }
    run.end = r.t;
    run.pitches.push(r.pitch);
    if (r.level > run.peak) run.peak = run.dip = r.level;
    run.dip = Math.min(run.dip, r.level);
  });

  const notes = runs.filter(({ start, end, pitches }) => {
    const middle = median(pitches);
    return end - start >= MIN_NOTE && median(pitches.map((p) => Math.abs(p - middle))) < MAX_WOBBLE;
  });
  const t0 = notes[0]?.start ?? 0;
  return notes.map(({ start, end, note }) => [start - t0, end - start, note]);
}
