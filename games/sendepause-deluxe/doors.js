// Die Türen von Studio und Garderobe. Wer davor steht, öffnet oder schließt sie, für alle anderen gehen sie von selbst auf. Reine Regeln, act läuft nur beim Host.
import { CHEF_PATH, CROWD_SEATED, distance, DOORS, guestAt } from './layout.js';
import { doorOpen as outdoors } from './outside.js';

const REACH = 2.4, NEAR = 1.3, SWING = 2500; // ms: so lange bleibt sie für jemanden offen, dessen Weg die Regeln nicht kennen
export const NAMES = { studio: 'Studiotür', dressing: 'Garderobe' };
export const freshDoors = () => ({ studio: true, dressing: true, walkers: '' });
const passing = (s, spot) => distance(s.host, spot) < NEAR || !!(s.pre && s.interns?.here && distance(s.interns, spot) < NEAR) || !!(s.lady && !s.lady.table && s.lady.desk === undefined && [guestAt(s.lady, s.t)].some((p) => p && distance(p, spot) < NEAR)) || !!((s.stage?.chef ?? s.chef) && [guestAt(s.stage?.chef ?? s.chef, s.t, CHEF_PATH)].some((p) => p && distance(p, spot) < NEAR));
// Bringt die Crew gerade die Ziege oder den Superfan hinaus?
const escorting = (s) => s.mishaps.some((m) => (m.type === 'goat' && !!m.holder) || (m.type === 'fan' && !!m.holders?.length));
const figureIn = (s) => passing(s, DOORS.studio) || s.mishaps.some((m) => m.phase === 'on' && ['goat', 'fan'].includes(m.type) && distance(m, DOORS.studio) < NEAR);
const inFrame = (s, id) => { const [x1, z1, x2, z2] = DOORS[id].box; return s.players.find((q) => q.x > x1 - 0.3 && q.x < x2 + 0.3 && q.z > z1 - 0.3 && q.z < z2 + 0.3); };
// Steht sie gerade von selbst offen? Dann kann sie niemand schließen
export const held = (s, id) => (id === 'studio' ? outdoors(s) || escorting(s) || !!(s.pre && s.pre.at < CROWD_SEATED) : false) || passing(s, DOORS[id]);
export const isOpen = (s, id) => !!s.doors?.[id] || held(s, id);
export const openDoors = (s) => Object.keys(DOORS).filter((id) => isOpen(s, id));

// Jeden Tick: Wer gerade in einer Tür steht, hält sie offen. Figuren, die kommen oder gehen, öffnen das Studio.
// In der Sendung fällt die Studiotür hinter ihnen wieder zu, außer die Crew bringt selbst jemanden hinaus
export function tick(s) {
  for (const id of Object.keys(DOORS)) if (held(s, id)) s.doors[id] = true;
  const d = s.doors, key = [...s.mishaps.filter((m) => m.phase === 'on' && ['goat', 'boss', 'fan'].includes(m.type)).map((m) => m.id), s.lady?.from, (s.stage?.chef ?? s.chef)?.from].filter((x) => x !== undefined).join(',');
  const changed = key !== d.walkers, through = figureIn(s), escort = escorting(s);
  if (changed) d.walkers = key;
  if (changed || through) d.studio = true;
  if (s.pre) return;
  if (changed && !d.escort) d.until = s.t + SWING; // wer eben hinausgebracht wurde, lässt sie offen
  else if (through) d.until = Math.max(d.until ?? 0, s.t);
  d.escort = escort;
  if (escort) delete d.until;
  if (d.until === undefined || s.t < d.until || through || held(s, 'studio') || inFrame(s, 'studio')) return;
  d.studio = false;
  delete d.until;
}

export function act(ctx, p, name) {
  const id = Object.keys(DOORS).find((x) => name === `door${x}`), { s } = ctx;
  if (!id) return false;
  if (distance(p, DOORS[id]) > REACH || held(s, id)) return true;
  const blocked = s.doors[id] && inFrame(s, id);
  if (blocked) ctx.say(blocked === p ? 'steht selbst in der Tür, die zugehen soll.' : `will die Tür schließen. ${blocked.name} steht mitten drin.`, false, 'silly', p.name);
  else s.doors[id] = !s.doors[id];
  return true;
}

// Hinweis fürs Studio: in der Sendung die offene Tür schließen, außer sie lässt sich gerade nicht schließen
export function card(v, id) {
  const p = v.players.find((q) => q.id === id);
  if (v.pre || !p?.posts.includes('crowd') || !isOpen(v, 'studio') || held(v, 'studio') || outdoors(v)) return null;
  return { key: 'studioDoor', text: 'Die Studiotür steht offen. Mach sie zu!' };
}
