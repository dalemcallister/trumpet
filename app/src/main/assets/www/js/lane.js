// The moving strip of notes. Height is pitch, length is time, colour is fingering.

import { fingering, fingeringLabel, noteName } from './theory.js';
import { barIndexAt } from './timing.js';

export const COLOURS = {
  '': '#f2f4f7', 2: '#ffd166', 1: '#ff9f5a', 12: '#ff7b89', 23: '#c79bff', 13: '#7cb0ff', 123: '#5fd6c4',
};
const NOW = 0.24; // where "now" sits across the strip

export function drawLane(canvas, { song, bars, position, loop }) {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const dpr = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);

  const scale = Math.max(56, w / 9) * song.zoom; // pixels per beat
  const x = (beat) => w * NOW + (beat - position) * scale;
  const first = position - (w * NOW) / scale;
  const last = position + (w * (1 - NOW)) / scale;
  const rowH = 38;
  const span = Math.max(song.high - song.low, 1);
  const y = (n) => 24 + (1 - (n - song.low) / span) * (h - 32 - rowH);

  if (loop) {
    g.fillStyle = 'rgba(242, 178, 60, 0.10)';
    g.fillRect(x(loop.start), 0, (loop.end - loop.start) * scale, h);
  }

  g.font = '12px system-ui, sans-serif';
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  for (let i = barIndexAt(bars, Math.max(first, 0)); i < bars.length && bars[i].start < last; i++) {
    g.fillStyle = '#33415a';
    g.fillRect(x(bars[i].start), 0, 1, h);
    g.fillStyle = '#9aa8bf';
    g.fillText(String(i + 1), x(bars[i].start) + 5, 10);
  }

  for (const [start, length, n] of song.melody) {
    if (start + length < first) continue;
    if (start > last) break;
    const left = x(start) + 1;
    const width = Math.max(length * scale - 3, 5);
    const active = position >= start && position < start + length;
    g.globalAlpha = position >= start + length ? 0.35 : 1;
    g.fillStyle = COLOURS[fingering(n)] ?? '#75839b';
    g.beginPath();
    g.roundRect(left, y(n), width, rowH, 7);
    g.fill();
    if (active) {
      g.lineWidth = 3;
      g.strokeStyle = '#fff';
      g.stroke();
    }
    g.fillStyle = '#101828';
    g.textAlign = 'center';
    const middle = left + width / 2;
    g.font = '700 15px system-ui, sans-serif';
    g.fillText(noteName(n), middle, y(n) + 13);
    g.font = '700 12px system-ui, sans-serif';
    const label = [fingeringLabel(n), fingering(n) || '0'].find((t) => g.measureText(t).width <= width);
    if (label) g.fillText(label, middle, y(n) + 29);
    g.globalAlpha = 1;
  }

  g.fillStyle = '#f2b23c';
  g.fillRect(w * NOW - 1, 0, 2, h);
}
