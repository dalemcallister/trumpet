// Song positions are in quarter-note beats. Tempo and meter maps are sorted by beat.

export function secondsAt(tempos, beat) {
  let sec = 0;
  for (let i = 0; i < tempos.length; i++) {
    const end = tempos[i + 1]?.beat ?? Infinity;
    sec += ((Math.min(beat, end) - tempos[i].beat) * 60) / tempos[i].bpm;
    if (beat <= end) break;
  }
  return sec;
}

export function beatAt(tempos, sec) {
  let t = 0;
  for (let i = 0; ; i++) {
    const end = tempos[i + 1]?.beat ?? Infinity;
    const len = ((end - tempos[i].beat) * 60) / tempos[i].bpm;
    if (sec <= t + len) return tempos[i].beat + ((sec - t) * tempos[i].bpm) / 60;
    t += len;
  }
}

/** Every bar up to `end` as { start, length, step }, where step is one click. */
export function barsOf(meters, end) {
  const bars = [];
  let beat = 0;
  let m = 0;
  while (beat < end - 1e-6) {
    while (meters[m + 1] && meters[m + 1].beat <= beat + 1e-6) m++;
    const step = 4 / meters[m].den;
    const full = meters[m].num * step;
    const length = Math.min(full, (meters[m + 1]?.beat ?? Infinity) - beat);
    bars.push({ start: beat, length, step });
    beat += length;
  }
  return bars;
}

export function barIndexAt(bars, beat) {
  let i = bars.length - 1;
  while (i > 0 && bars[i].start > beat + 1e-6) i--;
  return i;
}
