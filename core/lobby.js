// The lobby shared by the games: where everyone stands for the group picture, and buttons to try the emotes
import { EMOTES } from './gestures/emotes.js';

// Rows of four, centred on origin, later rows behind and slightly offset
export function groupSpot(players, p, origin) {
  const i = players.indexOf(p), row = Math.floor(i / 4), columns = Math.min(4, players.length - row * 4);
  return { x: origin.x + ((columns - 1) / 2 - i % 4) * 0.95 + row * 0.4, z: origin.z + row * 1.1 };
}

export function emoteButtons(list, emote) {
  list.append(...EMOTES.map((e, i) => Object.assign(document.createElement('button'), { type: 'button', title: e.name, ariaLabel: e.name, textContent: e.icon, onclick: () => emote(i) })));
}

// Points a link at the character editor and keeps the typed name for it: the editor reads the same 'name' key
export function editorLink(link, nameInput, { location = globalThis.location, storage } = {}) {
  link.href = `../../character/?back=${encodeURIComponent(location.pathname + location.search + location.hash)}`;
  const keep = () => {
    const name = nameInput.value.trim();
    if (!name) return;
    try { (storage ?? globalThis.localStorage).setItem('name', name); } catch { /* no storage: the name is just not kept */ }
  };
  link.addEventListener('click', keep);
  link.addEventListener('auxclick', keep);
}
