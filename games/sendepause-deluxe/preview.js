// Vorschau: was nach der aktuellen Rubrik kommt, bis zur nächsten wechselnden Rubrik oder dem Finale. Reine Regeln.
import { RUBRICS, segmentAt } from './rundown.js';
import { titleOf } from './rehearsal.js';

const SOON = 15_000; // so kurz vor dem Wechsel wird die Vorschau hervorgehoben

// Namen ab der Liste bis einschließlich der ersten wechselnden Rubrik oder des Finales
function upcoming(list) {
  const names = [];
  for (const g of list) {
    names.push(RUBRICS[g.id].name);
    if (g.id === 'finale' || RUBRICS[g.id].slot) break;
  }
  return names;
}
const join = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')}, dann ${names.at(-1)}`);

// v.pre: Vorlauf mit Proben. Die nächste Probe kommt zuerst, dann die Sendung. Gäste entfallen unter drei Leuten
export function preview(v) {
  const rundown = v.pre?.rundown ?? v.rundown;
  if (v.pre) {
    const probe = (v.pre.queue ?? []).find((q) => q.id !== 'guest' || v.players.length >= 3);
    if (probe) return { text: `Danach: Probe ${titleOf(probe)}`, soon: false };
    return { text: `Danach: ${join(upcoming(rundown))}`, soon: false };
  }
  const seg = segmentAt(rundown, v.t), names = upcoming(rundown.filter((g) => g.n > seg.n));
  if (!names.length) return null;
  return { text: `Danach: ${join(names)}`, soon: seg.until - v.t <= SOON };
}
