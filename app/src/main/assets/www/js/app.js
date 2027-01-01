import { STARTERS, EXERCISES, GOALS } from './songs.js';
import { parseMidi, toMelody, guessMelody } from './midi.js';
import { noteName, fingering, fingeringLabel, airLevel, fitShift, WRITTEN_OFFSET } from './theory.js';
import { allSongs, saveSong, deleteSong } from './store.js';
import { Listener } from './listen.js';
import { toNotes } from './pitch.js';
import { videoId, embedUrl, searchUrl } from './youtube.js';
import { Player } from './player.js';
import { drawLane } from './lane.js';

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
  $('goals').replaceChildren(...GOALS.map(({ slot, title, warmup, video }) => {
    const make = () => openCapture({ id: slot, title, video });
    const own = imported.find((s) => s.id === slot);
    if (own) return item(title, 'Ready to practise', () => openSong(own),
      own.heard && { label: 'Redo', action: make });
    const exercise = EXERCISES.find((e) => e.id === warmup);
    return item(title, 'Tap to make the tutorial', make,
      { label: 'Warm-up', action: () => openSong(exercise) });
  }));
  $('starters').replaceChildren(...STARTERS.map((s) => item(s.title, s.hint, () => openSong(s))));
  $('exercises').replaceChildren(...EXERCISES.map((s) => item(s.title, s.hint, () => openSong(s))));
  $('imported').replaceChildren(...imported
    .filter((s) => !GOALS.some((g) => g.slot === s.id))
    .map((s) => item(s.title, s.heard ? 'Made from YouTube' : 'MIDI file', () => openSong(s))));
}

function notify(text) {
  $('notice').textContent = text;
  $('notice').hidden = !text;
  if (text) scrollTo(0, 0);
}

$('add').addEventListener('click', () => pickFile(null));
$('file').addEventListener('change', async () => {
  const file = $('file').files[0];
  if (!file) return;
  try {
    const midi = parseMidi(await file.arrayBuffer());
    const part = guessMelody(midi.parts);
    const added = {
      ...midi,
      id: pendingSlot?.id ?? `file-${Date.now()}`,
      title: pendingSlot?.title ?? file.name.replace(/\.midi?$/i, ''),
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
});

// ---------- Making a tutorial from a video ----------

let target = null; // { id, title, video } being made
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
  target = t;
  notify('');
  $('songName').value = t.title;
  showVideo(t.video);
  $('hearing').textContent = '';
  $('library').hidden = true;
  $('capture').hidden = false;
  scrollTo(0, 0);
  history.pushState({}, '');
}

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
    localStorage.setItem('lastSearch', text); // names the video shared back from YouTube
    location.href = searchUrl(text);
  }
});

$('captureBack').addEventListener('click', () => history.back());
$('useFile').addEventListener('click', () => pickFile(target.id && target));

$('listen').addEventListener('click', async () => {
  if (!listening) {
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
  const made = {
    id: target.id ?? `video-${target.video}-${Date.now()}`,
    title: $('songName').value.trim() || 'Untitled song',
    heard: true,
    parts: [part],
    part: 0,
    // A beat is one second here: the recording's own timing is kept rather than guessing its tempo.
    tempos: [{ beat: 0, bpm: 60 }],
    meters: [{ beat: 0, num: 4, den: 4 }],
    shift: fitPart(part),
    speed: 70,
  };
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
  $('from').value = 1;
  $('to').value = Math.min(4, player.bars.length);
  $('from').max = $('to').max = player.bars.length;
  $('partRow').hidden = !r.parts || r.parts.length < 2;
  $('remove').hidden = !r.parts;
  removeArmed = false;
  $('remove').textContent = 'Remove this song';
  $('part').replaceChildren(...(r.parts ?? []).map((p, i) => new Option(`${i + 1}. ${p.name}`, i, false, i === r.part)));
  document.querySelector('[data-mix=backing]').hidden = !song.backing.length;
  player.mix.click = !r.heard;
  $('fixRow').hidden = !r.heard;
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
  if (change) notes[i][2] += change; else notes.splice(i, 1);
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
