// Rubriken der Sendung und ihr ausgeloster Ablauf. Zeiten in ms.
// pool: passende Pannen, avoid: hier verboten, calm: keine neuen Pannen, song: Stück in music.js, lines: Textgruppe des Moderators,
// slot: kommt für die beiden wechselnden Plätze infrage, set: Kulisse dazu, walks: der Moderator geht hin, stars: braucht Leute aus der Crew vor der Kamera, min: erst ab so vielen Leuten
export const RUBRICS = {
  intro: { name: 'Begrüßung', time: 32_000, pool: ['curse', 'camera'], song: 0, lines: 'hostIntro' },
  cooking: { name: 'Kochen', time: 65_000, slot: true, set: 'kitchen', walks: true, avoid: ['prop'], pool: ['goat', 'sneeze', 'parcel', 'curse'], song: 1, lines: 'hostCook' },
  shopping: { name: 'Teleshopping', time: 55_000, slot: true, set: 'stand', walks: true, pool: ['curse', 'camera', 'sneeze', 'fan'], avoid: ['prop'], song: 4, lines: 'hostShop' },
  clip: { name: 'Einspieler', time: 20_000, calm: true, pool: [], song: null, lines: 'hostClip' },
  guest: { name: 'Studiogast', time: 65_000, slot: true, guest: true, stars: true, avoid: ['prop'], pool: ['parcel', 'boss', 'blackout', 'curse'], song: 2, lines: 'hostBridge' },
  weather: { name: 'Wetter', time: 58_000, slot: true, set: 'weather', walks: true, pool: ['curse', 'goat', 'sneeze', 'camera'], avoid: ['prop'], song: 2, lines: 'hostSky' },
  quiz: { name: 'Quiz', time: 65_000, slot: true, stars: true, min: 2, set: 'desk', pool: ['curse', 'camera', 'parcel', 'blackout'], avoid: ['prop'], song: 2, lines: 'hostDesk' },
  outside: { name: 'Außenreporter', time: 89_000, slot: true, stars: true, min: 2, pool: ['camera', 'goat', 'parcel', 'fan'], avoid: ['prop', 'sneeze', 'curse', 'boss', 'blackout'], song: 4, lines: 'hostStreet' },
  change: { name: 'Umbau', time: 30_000, calm: true, pool: [], song: 0, lines: 'hostChange' },
  finale: { name: 'Finale', time: 48_000, pool: ['prop', 'fan', 'camera', 'sneeze'], song: 3, lines: 'hostFinale' },
};
export const CLIP_COUNT = 3;

// Was der Host im Regieplan einstellt: Zahl der Rubriken, abgeschaltete Rubriken und abgeschaltete Gastauftritte
export const COUNT = { min: 2, max: 12 };
export const PLAN = { count: COUNT.min, off: [], acts: [], pre: true }; // pre: Vorlauf vor der Sendung
const SLOTS = Object.keys(RUBRICS).filter((id) => RUBRICS[id].slot);
const MOST_CLIPS = 3;
// Bleibt mit dieser Crew keine gewählte Rubrik übrig, kommen alle infrage
export function allowed(plan = PLAN, players = 4, can = () => true) {
  const fits = SLOTS.filter((id) => players >= (RUBRICS[id].min ?? 1) && can(id)), left = fits.filter((id) => !plan.off.includes(id));
  return left.length ? left : fits;
}
export function cleanPlan(plan, acts = []) {
  const count = Math.round(Number(plan?.count)), known = (list, all) => { const off = all.filter((id) => Array.isArray(list) && list.includes(id)); return off.length < all.length ? off : []; };
  return { count: Number.isFinite(count) ? Math.max(COUNT.min, Math.min(COUNT.max, count)) : COUNT.min, off: known(plan?.off, SLOTS), acts: known(plan?.acts, acts), pre: plan?.pre !== false };
}
// SPAN: Schätzung der Rubriken und des Umbaus je Stufe. Leicht gibt mehr Zeit, Primetime weniger
export const SPAN = { easy: 1.2, normal: 1, hard: 0.95 };
// So lang wird die Sendung ungefähr, in Minuten
export function minutes(plan, players = 4, level = 'normal', can = () => true) {
  const ids = allowed(plan, players, can), mean = ids.reduce((sum, id) => sum + RUBRICS[id].time, 0) / ids.length, span = SPAN[level];
  return Math.round((RUBRICS.intro.time + RUBRICS.finale.time + (plan.count * mean + (ids.length > 1 ? (plan.count - 1) * RUBRICS.change.time : 0)) * span) / 60_000);
}

// n: Platz im Ablauf, denn eine Rubrik kann mehrmals vorkommen. clip: erster Film, danach reihum.
// players: Kleine Teams haben mehr Zeit zum Umbauen. Den Einspieler davor können alle schon nutzen
export function buildRundown(ids, clip = 0, players = 3, level = 'normal') {
  const time = (id, n) => (id !== 'change' ? RUBRICS[id].time * (RUBRICS[id].slot ? SPAN[level] : 1) : RUBRICS.change.time * (players <= 2 ? 1.5 : 1) * SPAN[level] - (ids[n - 1] === 'clip' ? RUBRICS.clip.time : 0));
  let t = 0, film = clip;
  return ids.map((id, n) => { const from = t; t += time(id, n); return { id, n, from, until: t, ...(id === 'clip' && { clip: film++ % CLIP_COUNT }) }; });
}
const stars = (list) => list.filter((id) => RUBRICS[id].stars).length;
// Zwei Rubriken: Was zweimal gefehlt hat, kommt sicher, was gerade dran war, möglichst nicht
function pair(random, ids, age) {
  const crowd = (list) => list.length > 2 || stars(list) > 1;
  let best = null, least = Infinity;
  for (const a of ids) for (const b of ids) {
    if (a === b || crowd([a, b])) continue;
    const left = ids.filter((id) => id !== a && id !== b); // was übrig bleibt, muss nächstes Mal noch hineinpassen
    const cost = left.filter((id) => age(id) >= 2).length * 10 + (crowd(left.filter((id) => age(id) === 1)) ? 5 : 0) + [a, b].filter((id) => !age(id)).length * 0.4 + random();
    if (cost < least) { least = cost; best = [a, b]; }
  }
  return best;
}
// Viele Rubriken: Jede kommt gleich oft, nie zweimal hintereinander, und die Crew steht selten zweimal nacheinander vor der Kamera
function series(random, ids, age, count) {
  const list = [], used = (id) => list.filter((x) => x === id).length;
  while (list.length < count) {
    const last = list.at(-1), cost = (id) => used(id) * 10 - Math.min(3, age(id)) + (last && stars([last, id]) > 1 ? 4 : 0) + random() * 2;
    list.push(ids.filter((id) => id !== last || ids.length === 1).map((id) => [cost(id), id]).sort((a, b) => a[0] - b[0])[0][1]);
  }
  return list;
}
// ages: Sendungen seit dem letzten Mal. Zwischen zwei Rubriken wird umgebaut, mal mit und mal ohne Einspieler davor
// unknown: Rubriken, die diese Crew noch nicht kennt. Davon kommen höchstens zwei in die Sendung, welche, entscheidet das Los
export function drawRundown(random, ages = {}, players = 4, plan = PLAN, level = 'normal', can = () => true, unknown = []) {
  let ids = allowed(plan, players, can);
  const open = ids.filter((id) => unknown.includes(id));
  if (open.length > 2) {
    const keep = open.map((id) => [random(), id]).sort((a, b) => a[0] - b[0]).slice(0, 2).map((x) => x[1]);
    ids = ids.filter((id) => !open.includes(id) || keep.includes(id));
  }
  const age = (id) => ages[id] ?? 0;
  const list = (plan.count === 2 && pair(random, ids, age)) || series(random, ids, age, plan.count);
  let clips = 0;
  const between = () => { if (ids.length === 1) return []; const clip = clips < MOST_CLIPS && random() < 0.5 && can('clip'); clips += clip; return clip ? ['clip', 'change'] : ['change']; };
  return buildRundown(['intro', ...list.flatMap((id, i) => (i ? [...between(), id] : [id])), 'finale'], Math.floor(random() * CLIP_COUNT), players, level);
}
export const aged = (ages, rundown) => Object.fromEntries(Object.keys(RUBRICS).filter((id) => RUBRICS[id].slot).map((id) => [id, rundown.some((g) => g.id === id) ? 0 : (ages[id] ?? 0) + 1]));
export const segmentAt = (rundown, t) => { const g = rundown.find((x) => t < x.until) ?? rundown.at(-1); return { ...RUBRICS[g.id], ...g }; };
export const showTime = (rundown) => rundown.at(-1).until;
// Ende, das erst durch Ereignisse gesetzt wird: weit genug weg, um nie zu laufen
export const FAR_OFF = 1e12;
// Verschiebt das Ende von Rubrik n und alles danach um by ms. Nie vor Beginn der Rubrik oder vor jetzt
export function moveEnd(s, n, by) {
  const g = s.rundown.find((x) => x.n === n), delta = Math.max(by, Math.max(s.t, g.from) - g.until);
  s.rundown = s.rundown.map((x) => (x.n === n ? { ...x, until: x.until + delta } : x.n > n ? { ...x, from: x.from + delta, until: x.until + delta } : x));
}
