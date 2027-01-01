// The looks of the people in a room, by player id. Every value is cleaned on the way in.
// Pure: no three, no DOM.
import { cleanLook, dress, lookFor } from './look.js';

export function createLooks() {
  const looks = new Map();
  const set = (id, value) => {
    const look = cleanLook(value);
    if (look === null) return null;
    looks.set(id, look);
    return look;
  };
  return {
    set,
    // Takes a record of { [id]: look }. Anything that is not a plain object is ignored.
    merge(record) {
      if (typeof record !== 'object' || record === null || Array.isArray(record)) return;
      for (const [id, value] of Object.entries(record)) set(id, value);
    },
    remove(id) { looks.delete(id); },
    keep(ids) {
      const wanted = new Set(ids);
      for (const id of [...looks.keys()]) if (!wanted.has(id)) looks.delete(id);
    },
    clear() { looks.clear(); },
    all() { return Object.fromEntries(looks); },
    // The options person() draws: the stored look, or the rolled one from name and color.
    of(player) {
      return dress(looks.get(player.id) ?? lookFor(player.name, player.color), player.color);
    },
  };
}
