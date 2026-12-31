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

// Shifts the picture into the space right of the card (cardRight in px) and zooms out until the group fits.
// distance = from the camera to the group, in metres
export function frameGroup(camera, count, cardRight, width, height, distance) {
  const free = width - cardRight, metres = Math.min(4, count) * 0.95 + 0.6;
  const pixelsPerMetre = height / (2 * distance * Math.tan(camera.fov * Math.PI / 360));
  camera.zoom = Math.max(0.35, Math.min(1, free * 0.95 / (metres * pixelsPerMetre)));
  camera.setViewOffset(width, height, -cardRight / 2, 0, width, height);
}
