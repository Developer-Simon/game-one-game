// The player's own character: file format, local storage and the way back to the game.
// Pure functions, no DOM at load time. The storage default is read only inside calls.
import { FEATURES, cleanLook } from './look.js';

export const MAX_FILE = 10 * 1024;
const KEY = 'character';
const TYPE = 'game-one-character';
const VERSION = 1;

export function serialize(look) {
  return JSON.stringify({ type: TYPE, version: VERSION, look }, null, 2);
}

// Reads a character file. `replaced` is true when a feature had an unknown value or the file has an unknown feature name.
export function parseCharacter(text) {
  if (new TextEncoder().encode(text).length > MAX_FILE) return { error: 'size' };
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { error: 'json' };
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return { error: 'type' };
  if (data.type !== TYPE || typeof data.version !== 'number') return { error: 'type' };
  const look = cleanLook(data.look);
  if (look === null) return { error: 'type' };
  const known = new Set(FEATURES.map((f) => f.id));
  const replaced = Object.keys(data.look).some((id) => !known.has(id))
    || FEATURES.some((f) => Object.hasOwn(data.look, f.id)
      && !f.options.some((o) => o.id === data.look[f.id]));
  return { look, replaced };
}

export function loadCharacter(storage) {
  try {
    const text = (storage ?? globalThis.localStorage).getItem(KEY);
    if (text === null) return null;
    const result = parseCharacter(text);
    return 'look' in result ? result.look : null;
  } catch {
    return null;
  }
}

export function saveCharacter(look, storage) {
  try {
    const clean = cleanLook(look);
    if (clean === null) return false;
    (storage ?? globalThis.localStorage).setItem(KEY, serialize(clean));
    return true;
  } catch {
    return false;
  }
}

export function clearCharacter(storage) {
  try {
    (storage ?? globalThis.localStorage).removeItem(KEY);
    return true;
  } catch {
    return false;
  }
}

// A download name from the player's name: lower case, runs of other characters become one hyphen.
export function fileName(playerName) {
  const slug = typeof playerName === 'string'
    ? playerName.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '')
    : '';
  return slug ? `figur-${slug}.json` : 'figur.json';
}

// Where "back" leads: a URL of this site under the app root's games/, otherwise the app root.
// The app root is the parent of the character/ folder the page is in.
export function backTarget(value, pageUrl) {
  const page = new URL(pageUrl);
  const path = page.pathname;
  const i = path.lastIndexOf('/character/');
  const root = i >= 0 ? path.slice(0, i + 1) : path.slice(0, path.lastIndexOf('/') + 1);
  const home = new URL(root, page.origin).href;
  if (typeof value !== 'string') return home;
  try {
    const url = new URL(value, page.origin + root);
    if (url.origin !== page.origin || !url.pathname.startsWith(root + 'games/')) return home;
    return url.href;
  } catch {
    return home;
  }
}
