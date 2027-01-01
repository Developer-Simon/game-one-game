// The soundboard snippets the players load themselves. They stay in the browser (IndexedDB) and never go over the network.
import { BOARD, matchFiles } from './board.js';

export const memes = new Map(); // id -> AudioBuffer
const listeners = new Set(), MAX = 5_000_000;
export const onMemes = (fn) => listeners.add(fn);
const changed = () => listeners.forEach((fn) => fn());

// An AudioBuffer fits every AudioContext, and decoding needs no click
const decode = async (blob) => new OfflineAudioContext(1, 1, 44100).decodeAudioData(await blob.arrayBuffer());

const done = (request) => new Promise((ok, fail) => { request.onsuccess = () => ok(request.result); request.onerror = () => fail(request.error); });
let db;
async function store(mode) {
  db ??= new Promise((ok, fail) => {
    const open = indexedDB.open('sendepause', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('memes');
    open.onsuccess = () => ok(open.result);
    open.onerror = () => fail(open.error);
  });
  return (await db).transaction('memes', mode).objectStore('memes');
}

export async function loadStored() {
  try {
    const keys = await done((await store('readonly')).getAllKeys());
    for (const id of keys) {
      if (!BOARD.some((b) => b.id === id)) continue;
      try { memes.set(id, await decode(await done((await store('readonly')).get(id)))); } catch { console.warn(`Sound unlesbar: ${id}`); }
    }
  } catch { /* private window: then only for this session */ }
  changed();
}

// Returns how many were matched and which files fit nowhere
export async function addFiles(list) {
  const files = [], unreadable = [];
  for (const blob of list) {
    try {
      if (blob.size > MAX) throw new Error('zu groß');
      const buffer = await decode(blob);
      files.push({ name: blob.name, seconds: buffer.duration, buffer, blob });
    } catch { unreadable.push(blob.name); }
  }
  const { found, unmatched } = matchFiles(files);
  let kept = true;
  for (const [id, file] of found) {
    memes.set(id, file.buffer);
    try { await done((await store('readwrite')).put(file.blob, id)); } catch { kept = false; }
  }
  changed();
  return { added: found.size, unmatched: [...unmatched.map((f) => f.name), ...unreadable], kept };
}

export async function clearMemes() {
  memes.clear();
  try { await done((await store('readwrite')).clear()); } catch { /* nothing stored */ }
  changed();
}

// Re-spoken version (clips/board-<id>-<voice>.mp3) for everyone who lacks the file
const backups = new Map();
export function backup(id, voice) {
  const key = `${id}-${voice + 1}`;
  if (!backups.has(key)) backups.set(key, fetch(new URL(`./clips/board-${key}.mp3`, import.meta.url))
    .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(r.status)))).then(decode)
    .catch(() => { backups.delete(key); return null; }));
  return backups.get(key);
}
// Cue times of the re-spoken versions: { id: { cues: [per voice] } }
let spoken = {};
fetch(new URL('./clips/board.json', import.meta.url)).then((r) => r.json()).then((all) => { spoken = all; }).catch(() => {});
// Without own cues, those of the originals are stretched to the new length
export function backupCues(id, voice, seconds) {
  const entry = BOARD.find((b) => b.id === id);
  return spoken[id]?.cues?.[voice] ?? (entry?.cues ?? []).map((c) => c * seconds / (entry.seconds ?? seconds));
}

// How far the mouth opens: loudness in slices of 1/MOUTH_RATE seconds, 0 to 1
export const MOUTH_RATE = 30;
const envelopes = new WeakMap();
export function mouthOf(buffer) {
  if (!envelopes.has(buffer)) {
    const data = buffer.getChannelData(0), step = Math.floor(buffer.sampleRate / MOUTH_RATE);
    const loud = Array.from({ length: Math.ceil(data.length / step) }, (_, i) => Math.sqrt(data.subarray(i * step, (i + 1) * step).reduce((sum, x) => sum + x * x, 0) / step));
    const top = Math.max(0.01, ...loud);
    envelopes.set(buffer, loud.map((v) => (v < top * 0.08 ? 0 : Math.min(1, v / (top * 0.7)))));
  }
  return envelopes.get(buffer);
}
