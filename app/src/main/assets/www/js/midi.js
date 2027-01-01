// Reads Standard MIDI Files (formats 0 and 1).

const DRUMS = 9;

export function parseMidi(buffer) {
  const d = new DataView(buffer);
  let p = 0;
  const tag = () => {
    const s = String.fromCharCode(d.getUint8(p), d.getUint8(p + 1), d.getUint8(p + 2), d.getUint8(p + 3));
    p += 4;
    return s;
  };
  if (d.byteLength < 14 || tag() !== 'MThd') throw new Error('This is not a MIDI file.');
  const headerLength = d.getUint32(p);
  const format = d.getUint16(p + 4);
  const division = d.getUint16(p + 8);
  p += 4 + headerLength;
  if (format > 1) throw new Error('This type of MIDI file is not supported.');
  if (division & 0x8000 || !division) throw new Error('This MIDI file uses video timing, which is not supported.');

  const tempos = [];
  const meters = [];
  const parts = new Map();
  let title = '';
  let track = 0;
  const text = (at, len) =>
    new TextDecoder('latin1').decode(new Uint8Array(buffer, at, len)).replace(/\0/g, '').trim();

  while (p + 8 <= d.byteLength) {
    const type = tag();
    const length = d.getUint32(p);
    p += 4;
    const end = Math.min(p + length, d.byteLength);
    if (type !== 'MTrk') { p = end; continue; }

    const varint = () => {
      let v = 0;
      let b;
      do { b = d.getUint8(p++); v = v * 128 + (b & 0x7f); } while (b & 0x80);
      return v;
    };
    let tick = 0;
    let status = 0;
    let trackName = '';
    const open = new Map();
    const found = [];
    const programs = new Map();

    while (p < end) {
      tick += varint();
      const beat = tick / division;
      if (d.getUint8(p) & 0x80) status = d.getUint8(p++);
      if (status === 0xff) {
        const meta = d.getUint8(p++);
        const len = varint();
        if (meta === 0x51) tempos.push({ beat, bpm: 6e7 / ((d.getUint16(p) << 8) | d.getUint8(p + 2)) });
        if (meta === 0x58) meters.push({ beat, num: d.getUint8(p), den: 2 ** d.getUint8(p + 1) });
        if (meta === 0x03 && !trackName) trackName = text(p, len);
        p += len;
        if (meta === 0x2f) break;
      } else if (status === 0xf0 || status === 0xf7) {
        p += varint();
      } else if (status >= 0x80) {
        const kind = status >> 4;
        const channel = status & 15;
        const a = d.getUint8(p++);
        const b = kind === 0xc || kind === 0xd ? 0 : d.getUint8(p++);
        const key = channel * 128 + a;
        if (kind === 0xc && !programs.has(channel)) programs.set(channel, a);
        if (kind === 9 && b > 0) {
          if (!open.has(key)) open.set(key, []);
          open.get(key).push(beat);
        } else if (kind === 8 || kind === 9) {
          const start = open.get(key)?.shift();
          if (start !== undefined && beat > start) found.push({ channel, note: [start, beat - start, a] });
        }
      } else {
        throw new Error('This MIDI file is damaged.');
      }
    }
    p = end;
    if (track === 0) title = trackName;
    for (const { channel, note } of found) {
      if (channel === DRUMS) continue;
      const key = `${track}/${channel}`;
      if (!parts.has(key)) parts.set(key, partOf(trackName, programs.get(channel)));
      parts.get(key).notes.push(note);
    }
    track++;
  }

  const list = [...parts.values()];
  if (!list.length) throw new Error('No notes were found in this file.');
  for (const part of list) part.notes.sort((x, y) => x[0] - y[0] || y[2] - x[2]);
  return {
    title,
    parts: list,
    tempos: normalise(tempos, { beat: 0, bpm: 120 }),
    meters: normalise(meters, { beat: 0, num: 4, den: 4 }),
  };
}

const FAMILIES = ['Piano', 'Bells', 'Organ', 'Guitar', 'Bass', 'Strings', 'Choir', 'Brass',
  'Sax or reed', 'Flute', 'Synth lead', 'Synth pad', 'Effects', 'World', 'Percussion', 'Effects'];

function partOf(trackName, program = 0) {
  const sound = { 56: 'Trumpet', 57: 'Trombone', 59: 'Muted trumpet' }[program] ?? FAMILIES[program >> 3];
  return { name: trackName ? `${trackName} (${sound})` : sound, program, notes: [] };
}

/** Sort, keep the last entry at each beat, and make sure the map begins at beat 0. */
function normalise(map, fallback) {
  const byBeat = new Map();
  for (const e of map) byBeat.set(e.beat, e);
  const out = [...byBeat.values()].sort((a, b) => a.beat - b.beat);
  if (!out.length || out[0].beat > 0) out.unshift(fallback);
  return out;
}

/** One note at a time: the top of each chord, each note ending when the next begins. */
export function toMelody(notes) {
  const line = [];
  for (const [start, length, pitch] of notes) {
    const last = line.at(-1);
    if (last && start - last[0] < 0.06) {
      if (pitch > last[2]) line[line.length - 1] = [last[0], length, pitch];
      continue;
    }
    if (last) last[1] = Math.min(last[1], start - last[0]);
    line.push([start, length, pitch]);
  }
  return line;
}

/** Best guess at the tune: a part named like one, else single notes in a singable range. */
export function guessMelody(parts) {
  const longest = Math.max(...parts.map((p) => p.notes.length));
  const score = ({ name, program, notes }) => {
    const line = toMelody(notes);
    const mean = line.reduce((sum, n) => sum + n[2], 0) / line.length;
    let s = line.length / notes.length;
    if (/melod|vocal|voice|lead|trumpet|sax|tune/i.test(name)) s += 2;
    if (/bass|drum|pad|string|chord|harmony|backing/i.test(name)) s -= 1;
    if (program >= 56 && program < 80) s += 1; // brass, reeds, flutes: instruments that carry tunes
    s += 0.5 * Math.min(1, line.length / (longest * 0.3)); // a few fills are not the tune
    if (mean < 52 || mean > 86) s -= 1;
    if (line.length < 12) s -= 0.5;
    return s;
  };
  const scores = parts.map(score);
  return scores.indexOf(Math.max(...scores));
}
