// The one backup file of the whole Spielekiste: name, character and every game's progress.
// Pure: no DOM, storage is passed in. Progress stays opaque, each game checks its own.
// Storage holds strings, the file holds them as real JSON. Version 1 files with strings still load.
import { parseCharacter } from './character.js';

export const MAX_FILE = 64 * 1024;
export const KEYS = ['name', 'character', 'sendepause-deluxe-progress'];
const TYPE = 'game-one-game-spielstand', VERSION = 1;
const OK = { name: (s) => s.length <= 20, character: (s) => 'look' in parseCharacter(s) };

// Back to the string the storage expects, indented the way its owner writes it
const INDENT = { character: 2 };
const nest = (key, value) => {
  if (key === 'name') return value;
  try { const json = JSON.parse(value); return json && typeof json === 'object' ? json : value; } catch { return value; }
};
const flat = (key, value) => (value && typeof value === 'object' ? JSON.stringify(value, null, INDENT[key]) : value);

const pick = (read) => Object.fromEntries(KEYS.flatMap((key) => {
  const value = read(key);
  return typeof value === 'string' && value !== '' && (OK[key]?.(value) ?? true) ? [[key, value]] : [];
}));

export function pack(storage) {
  const read = (key) => { try { return (storage ?? globalThis.localStorage).getItem(key); } catch { return null; } };
  const data = Object.fromEntries(Object.entries(pick(read)).map(([key, value]) => [key, nest(key, value)]));
  return JSON.stringify({ type: TYPE, version: VERSION, data }, null, 2);
}

// { data } or { error: 'size' | 'json' | 'type' }
export function unpack(text) {
  if (new TextEncoder().encode(text).length > MAX_FILE) return { error: 'size' };
  let file;
  try { file = JSON.parse(text); } catch { return { error: 'json' }; }
  if (file?.type !== TYPE || file.version !== VERSION || !file.data || typeof file.data !== 'object') return { error: 'type' };
  const data = pick((key) => (Object.hasOwn(file.data, key) ? flat(key, file.data[key]) : null));
  return Object.keys(data).length ? { data } : { error: 'type' };
}

// Writes what the file holds and leaves everything else as it is
export function apply(data, storage) {
  try {
    for (const [key, value] of Object.entries(data)) (storage ?? globalThis.localStorage).setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
