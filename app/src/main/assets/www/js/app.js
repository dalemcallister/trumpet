import { STARTERS, EXERCISES, GOALS } from './songs.js';
import { parseMidi, toMelody, guessMelody } from './midi.js';
import { notesByFingering, noteName, fingering, fingeringLabel, airLevel, fitShift, WRITTEN_OFFSET } from './theory.js';
import { barIndexAt } from './timing.js';
import { allSongs, saveSong, deleteSong } from './store.js';
import { Listener } from './listen.js';
import { toNotes } from './pitch.js';
import { videoId, embedUrl, searchUrl } from './youtube.js';
import { Player } from './player.js';
import { drawLane, COLOURS } from './lane.js';

const $ = (id) => document.getElementById(id);
const AIR = ['Very slow air', 'Slow air', 'Medium air', 'Fast air', 'Faster air', 'Fastest air'];

let imported = [];
let record = null; // the built-in or imported song being practised
let song = null; // `record` prepared for playing in the chosen key
let pendingSlot = null; // goal the next file is for
let removeArmed = false;
const player = new Player(() => refreshTransport());

// ---------- Library ----------

function item(title, hint, onOpen, extra) {
  const li = document.createElement('li');
  const main = document.createElement('button');
  const small = document.createElement('small');
  small.textContent = hint;
  main.append(title, small);
  main.addEventListener('click', onOpen);
  li.append(main);
  if (extra) {
    const b = document.createElement('button');
    b.textContent = extra.label;
    b.addEventListener('click', extra.action);
    li.append(b);
  }
  return li;
}

const pickFile = (slot) => {
  pendingSlot = slot;
  $('file').value = '';
  $('file').click();
};

function renderLibrary() {
  $('goals').replaceChildren(...GOALS.map(({ slot, title, video, beats, artist }) => {
    const make = () => openCapture({ id: slot, title, video, beats });
    const own = imported.find((s) => s.id === slot);
    if (own) return item(title, 'Ready to practise', () => openSong(own),
      own.video && { label: 'Edit', action: make });
    return item(title, 'Tap to find it',
      () => findSong({ id: slot, title }, `${title} ${artist}`), { label: 'YouTube', action: make });
  }));
  $('starters').replaceChildren(...STARTERS.map((s) => item(s.title, s.hint, () => openSong(s))));
  $('exercises').replaceChildren(...EXERCISES.map((s) => item(s.title, s.hint, () => openSong(s))));
  $('imported').replaceChildren(...imported
    .filter((s) => !GOALS.some((g) => g.slot === s.id))
    .map((s) => item(s.title, s.video ? 'Made from YouTube' : 'MIDI file', () => openSong(s),
      s.video && { label: 'Edit', action: () => openCapture(s) })));
}

function notify(text) {
  $('notice').textContent = text;
  $('notice').hidden = !text;
  if (text) scrollTo(0, 0);
}

$('add').addEventListener('click', () => pickFile(null));
$('file').addEventListener('change', async () => {
  const file = $('file').files[0];
  if (file) addMidi(await file.arrayBuffer(), file.name.replace(/\.midi?$/i, ''));
});

/** The Android shell opens a web search at this address and calls songFound() with the result. */
function findSong(slot, words) {
  pendingSlot = slot;
  location.href = `/find?song=${encodeURIComponent(words)}`;
}
window.songFound = async () => {
  const file = await fetch('/found.mid', { cache: 'no-store' });
  addMidi(await file.arrayBuffer(), pendingSlot.title);
};

async function addMidi(data, title) {
  try {
    const midi = parseMidi(data);
    const part = guessMelody(midi.parts);
    const added = {
      ...midi,
      id: pendingSlot?.id ?? `file-${Date.now()}`,
      title: pendingSlot?.title ?? title,
      part,
      shift: fitPart(midi.parts[part]),
      speed: 70,
    };
    await saveSong(added);
    imported = await allSongs();
    renderLibrary();
    openSong(added);
  } catch (e) {
    notify(e instanceof RangeError ? 'This MIDI file is damaged or incomplete.' : e.message);
  }
}

// ---------- Making a tutorial from a video ----------

let target = null; // { id, title, video, beats } being made
let tapped = null; // the song being copied note by note, saved after every tap
let beats = 1; // length of the next tapped note
let replaceArmed = false;
let listening = false;
const listener = new Listener(({ pitch }) => {
  $('hearing').textContent = pitch === null ? 'Listening…' : `Hearing ${noteName(Math.round(pitch) + WRITTEN_OFFSET)}`;
});

/** A new frame each time: changing an existing one's address would add a step to Back. */
function showVideo(id) {
  const frame = document.createElement('iframe');
  frame.title = 'YouTube video';
  frame.allow = 'autoplay; encrypted-media; fullscreen';
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  frame.src = embedUrl(id);
  $('video').replaceChildren(frame);
}

function openCapture(t) {
  target = { ...t, id: t.id ?? `video-${t.video}-${Date.now()}` };
  const saved = imported.find((s) => s.id === target.id);
  tapped = saved?.byHand ? saved : null;
  replaceArmed = false;
  showTapped();
  notify('');
  $('songName').value = t.title;
  showVideo(t.video);
  $('hearing').textContent = '';
  $('library').hidden = true;
  $('capture').hidden = false;
  scrollTo(0, 0);
  history.pushState({}, '');
}

/** Making a song a second way replaces the first, so ask once. */
function mayReplace(where) {
  const saved = imported.find((s) => s.id === target.id);
  if (!saved || replaceArmed) return true;
  replaceArmed = true;
  $(where).textContent = 'This replaces the tune you already have. Tap again to go ahead.';
  return false;
}

const newSong = (fields) => ({
  id: target.id,
  title: $('songName').value.trim() || 'Untitled song',
  video: target.video,
  part: 0,
  ...fields,
});

function showTapped() {
  const notes = tapped?.parts[0].notes ?? [];
  $('tapped').textContent = notes.length
    ? `${notes.length} note${notes.length > 1 ? 's' : ''}: ${notes.slice(-6).map((n) => noteName(n[2] + WRITTEN_OFFSET)).join('  ')}`
    : '';
  $('undo').disabled = $('rest').disabled = $('done').disabled = !notes.length;
  for (const b of $('lengths').querySelectorAll('button')) b.setAttribute('aria-pressed', Number(b.dataset.beats) === beats);
}

async function keepTapped() {
  showTapped();
  if (tapped.parts[0].notes.length) await saveSong(tapped);
  else { await deleteSong(tapped.id); tapped = null; }
  imported = await allSongs();
}

function tapNote(written) {
  player.preview(written);
  if (!tapped) {
    if (!mayReplace('tapped')) return;
    tapped = newSong({
      byHand: true,
      parts: [{ name: 'Tune', notes: [] }],
      length: 0,
      tempos: [{ beat: 0, bpm: 80 }],
      meters: [{ beat: 0, num: target.beats ?? 4, den: 4 }],
      shift: 0, // keep the fingerings exactly as the video shows them
      speed: 100,
    });
  }
  tapped.parts[0].notes.push([tapped.length, beats, written - tapped.shift - WRITTEN_OFFSET]);
  tapped.length += beats;
  keepTapped();
}

$('grid').append(...notesByFingering().map(([valves, notes]) => {
  const row = document.createElement('div');
  const label = document.createElement('span');
  label.textContent = fingeringLabel(notes[0]);
  row.append(label, ...notes.map((n) => {
    const b = document.createElement('button');
    b.textContent = noteName(n);
    b.style.background = COLOURS[valves];
    b.setAttribute('aria-label', `${noteName(n)}, ${fingeringLabel(n)}, ${AIR[airLevel(n) - 1]}`);
    b.addEventListener('click', () => tapNote(n));
    return b;
  }));
  return row;
}));
for (const b of $('lengths').querySelectorAll('button')) {
  b.addEventListener('click', () => { beats = Number(b.dataset.beats); showTapped(); });
}
$('undo').addEventListener('click', () => {
  const { notes } = tapped.parts[0];
  const last = notes.at(-1);
  // A rest is only extra length after the last note, so it goes first.
  if (tapped.length > last[0] + last[1]) tapped.length = last[0] + last[1];
  else tapped.length = notes.pop()[0];
  keepTapped();
});
$('rest').addEventListener('click', () => { tapped.length += beats; keepTapped(); });
$('done').addEventListener('click', async () => {
  tapped.title = $('songName').value.trim() || tapped.title;
  await keepTapped();
  openSong(tapped);
});

function stopListening() {
  listening = false;
  $('listen').textContent = 'Listen';
  return listener.stop();
}

$('find').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('query').value.trim();
  if (!text) return;
  const video = videoId(text);
  if (video) {
    openCapture({ title: '', video });
  } else {
    findSong({ title: text }, text);
  }
});

$('youtube').addEventListener('click', () => {
  const text = $('query').value.trim();
  if (!text) {
    notify('Type the song name at the top first. Then, in YouTube, tap Share on a video and choose Trumpet.');
    return;
  }
  localStorage.setItem('lastSearch', text); // names the video shared back from YouTube
  location.href = searchUrl(text);
});

$('captureBack').addEventListener('click', () => history.back());
$('useFile').addEventListener('click', () => pickFile({ id: target.id, title: $('songName').value.trim() || 'Untitled song' }));

$('listen').addEventListener('click', async () => {
  if (!listening) {
    if (!mayReplace('hearing')) return;
    try {
      await listener.start();
      listening = true;
      $('listen').textContent = 'Stop';
      $('hearing').textContent = 'Listening…';
    } catch {
      $('hearing').textContent = 'Allow the microphone so the app can hear the video.';
    }
    return;
  }
  const notes = toNotes(stopListening());
  if (notes.length < 3) {
    $('hearing').textContent = 'No clear tune heard. Turn the volume up, or try a part with the trumpet alone.';
    return;
  }
  const part = { name: 'Tune', notes };
  const made = newSong({
    heard: true,
    parts: [part],
    // A beat is one second here: the recording's own timing is kept rather than guessing its tempo.
    tempos: [{ beat: 0, bpm: 60 }],
    meters: [{ beat: 0, num: 4, den: 4 }],
    shift: fitPart(part),
    speed: 70,
  });
  await saveSong(made);
  imported = await allSongs();
  openSong(made);
});

// ---------- Practice ----------

const fitPart = (part) => fitShift(toMelody(part.notes).map((n) => n[2] + WRITTEN_OFFSET));

/** Turn a stored song into what the player and the note strip need. */
function prepare(r) {
  const shift = r.shift ?? 0;
  const move = (by) => ([b, l, n]) => [b, l, n + by];
  const melody = r.parts
    ? toMelody(r.parts[r.part].notes).map(move(shift + WRITTEN_OFFSET))
    : r.notes.map(move(shift));
  // The band changes key with the tune but never jumps octaves with it.
  const bandShift = ((shift % 12) + 18) % 12 - 6;
  const backing = (r.parts ?? []).filter((_, i) => i !== r.part).flatMap((p) => p.notes.map(move(bandShift)));
  const pitches = melody.map((n) => n[2]);
  return {
    melody,
    backing,
    tempos: r.tempos,
    meters: r.meters,
    length: r.length ?? Math.max(...r.parts.flatMap((p) => p.notes.map((n) => n[0] + n[1]))),
    zoom: r.heard ? 2 : 1, // beats are whole seconds in a song made by ear
    low: Math.min(...pitches),
    high: Math.max(...pitches),
  };
}

function openSong(r) {
  record = r;
  notify('');
  song = prepare(r);
  player.load(song);
  player.rate = (r.speed ?? 100) / 100;
  $('title').textContent = r.title;
  $('speed').value = r.speed ?? 100;
  const entry = barIndexAt(player.bars, song.melody[0][0]); // skip any introduction
  player.rest = player.bars[entry].start;
  $('from').value = entry + 1;
  $('to').value = Math.min(entry + 4, player.bars.length);
  $('from').max = $('to').max = player.bars.length;
  $('partRow').hidden = !r.parts || r.parts.length < 2;
  $('remove').hidden = !r.parts;
  removeArmed = false;
  $('remove').textContent = 'Remove this song';
  $('part').replaceChildren(...(r.parts ?? []).map((p, i) => new Option(`${i + 1}. ${p.name}`, i, false, i === r.part)));
  document.querySelector('[data-mix=backing]').hidden = !song.backing.length;
  player.mix.click = !r.heard;
  $('fixRow').hidden = !r.video;
  $('loopLabel').textContent = r.heard ? 'Repeat sections' : 'Repeat bars';
  const fromCapture = !$('capture').hidden;
  $('video').replaceChildren();
  $('library').hidden = $('capture').hidden = true;
  $('practice').hidden = false;
  scrollTo(0, 0);
  if (!fromCapture) history.pushState({}, ''); // otherwise Back would return to the finished video
  refreshSettings();
  refreshTransport();
  requestAnimationFrame(frame);
}

function closeSong() {
  player.pause();
  if (listening) stopListening();
  $('video').replaceChildren();
  $('practice').hidden = $('capture').hidden = true;
  $('library').hidden = false;
  renderLibrary();
}
addEventListener('popstate', closeSong);
$('back').addEventListener('click', () => history.back());

function refreshTransport() {
  $('play').textContent = player.playing ? 'Pause' : 'Play';
}

function refreshSettings() {
  const bpm = record.heard ? 0 : Math.round(record.tempos.at(-1).beat ? 0 : record.tempos[0].bpm * player.rate);
  $('speedOut').textContent = `${Math.round(player.rate * 100)}%${bpm ? `, ${bpm} beats a minute` : ''}`;
  const s = record.shift ?? 0;
  const steps = (n) => `${n} half-step${n > 1 ? 's' : ''}`;
  const size = Math.abs(s) % 12 ? steps(Math.abs(s)) : `${Math.abs(s) / 12} octave${Math.abs(s) > 12 ? 's' : ''}`;
  $('keyOut').textContent = s ? `${size} ${s > 0 ? 'higher' : 'lower'}` : 'Original';
  $('loop').setAttribute('aria-pressed', Boolean(player.loop));
  for (const b of $('mix').children) b.setAttribute('aria-pressed', player.mix[b.dataset.mix]);
}

// Built-in songs keep changes only while the app is open.
const persist = () => record.parts && saveSong(record);

function rebuild() {
  const { loop } = player;
  const at = player.playing ? player.position : player.rest;
  player.load(song = prepare(record));
  player.loop = loop;
  player.rest = Math.max(0, at);
  document.querySelector('[data-mix=backing]').hidden = !song.backing.length;
  refreshSettings();
  refreshTransport();
}

$('play').addEventListener('click', () => {
  if (player.playing) player.pause(); else player.play();
  refreshTransport();
});

function step(direction) {
  const at = player.position;
  player.pause();
  refreshTransport();
  const note = direction > 0
    ? song.melody.find((n) => n[0] > at + 1e-3) ?? song.melody.at(-1)
    : song.melody.findLast((n) => n[0] < at - 1e-3) ?? song.melody[0];
  player.rest = note[0];
  player.preview(note[2]);
}
$('prev').addEventListener('click', () => step(-1));
$('forward').addEventListener('click', () => step(1));

$('speed').addEventListener('input', () => {
  $('speedOut').textContent = `${$('speed').value}%`;
});
$('speed').addEventListener('change', () => {
  record.speed = Number($('speed').value);
  player.change(() => { player.rate = record.speed / 100; });
  refreshSettings();
  persist();
});

function setLoop(on) {
  const last = player.bars.length;
  const clamp = (v) => Math.max(1, Math.min(Math.round(Number(v)) || 1, last));
  const a = clamp($('from').value);
  const b = Math.max(a, clamp($('to').value));
  $('from').value = a;
  $('to').value = b;
  player.change(() => {
    const end = player.bars[b - 1];
    player.loop = on ? { start: player.bars[a - 1].start, end: end.start + end.length } : null;
    if (on) player.rest = player.loop.start;
  });
  refreshSettings();
}
$('loop').addEventListener('click', () => setLoop(!player.loop));
for (const id of ['from', 'to']) $(id).addEventListener('change', () => setLoop(Boolean(player.loop)));

for (const b of $('mix').children) {
  b.addEventListener('click', () => {
    player.mix[b.dataset.mix] = !player.mix[b.dataset.mix];
    refreshSettings();
  });
}

const shiftBy = (n) => {
  record.shift = Math.max(-36, Math.min(36, (record.shift ?? 0) + n));
  rebuild();
  persist();
};
$('down').addEventListener('click', () => shiftBy(-1));
$('up').addEventListener('click', () => shiftBy(1));

$('part').addEventListener('change', () => {
  record.part = Number($('part').value);
  record.shift = fitPart(record.parts[record.part]);
  rebuild();
  persist();
});

/** Correct the note now showing; a song made by ear has one stored note per note shown. */
function fixNote(change) {
  if (player.playing) player.pause();
  const { notes } = record.parts[0];
  const at = player.position;
  const i = song.melody.findIndex((n) => n[0] + n[1] > at + 1e-6);
  if (i < 0 || (!change && notes.length === 1)) return;
  if (change) {
    notes[i][2] += change;
  } else {
    const [gone] = notes.splice(i, 1);
    if (record.byHand) { // close the gap
      for (const n of notes.slice(i)) n[0] -= gone[1];
      record.length -= gone[1];
    }
  }
  rebuild();
  persist();
  if (change) player.preview(song.melody[i][2]);
}
$('fixDown').addEventListener('click', () => fixNote(-1));
$('fixUp').addEventListener('click', () => fixNote(1));
$('fixDelete').addEventListener('click', () => fixNote(0));

$('remove').addEventListener('click', async () => {
  if (!removeArmed) {
    removeArmed = true;
    $('remove').textContent = 'Tap again to remove it from this phone';
    return;
  }
  await deleteSong(record.id);
  imported = await allSongs();
  history.back();
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  player.pause();
  refreshTransport();
  if (listening) { stopListening(); $('hearing').textContent = 'Stopped. Tap Listen to start again.'; }
});

// ---------- Display ----------

let shown = '';
function frame() {
  if ($('practice').hidden) return;
  const position = player.position;
  drawLane($('lane'), { song, bars: player.bars, position, loop: player.loop });

  // Between notes, show the one coming up so the fingers can get there early.
  const i = song.melody.findIndex((n) => n[0] + n[1] > position + 1e-6);
  const note = song.melody[i] ?? song.melody.at(-1);
  const next = song.melody[i + 1];
  const waiting = player.playing && note[0] > position;
  const key = [i, waiting, player.countIn, player.playing, note[2]].join();
  if (key !== shown) {
    shown = key;
    const valves = fingering(note[2]);
    $('name').textContent = noteName(note[2]);
    $('air').textContent = player.countIn ? `Starts in ${player.countIn}`
      : waiting ? 'Get ready'
      : valves === null ? 'Out of trumpet range' : AIR[airLevel(note[2]) - 1];
    [...$('valves').children].forEach((v, n) => {
      v.textContent = n + 1;
      v.className = valves?.includes(n + 1) ? 'down' : '';
    });
    $('valves').setAttribute('aria-label', `Valves: ${fingeringLabel(note[2])}`);
    $('next').textContent = next && i >= 0 ? `${noteName(next[2])}  ${fingeringLabel(next[2])}` : 'End';
  }
  requestAnimationFrame(frame);
}

renderLibrary();
// A video shared from the YouTube app arrives as ?v=.
const shared = new URLSearchParams(location.search).get('v');
if (/^[\w-]{11}$/.test(shared ?? '')) {
  history.replaceState({}, '', 'index.html');
  openCapture({ title: localStorage.getItem('lastSearch') ?? '', video: shared });
  localStorage.removeItem('lastSearch');
}
allSongs().then((songs) => { imported = songs; renderLibrary(); },
  () => notify('Songs you add cannot be saved on this device.'));
