// Kochen: Die Regie hat das Rezept, das Studio die Zutaten, der Ton hört den Topf, und der Koch weiß nichts. Reine Regeln, läuft nur beim Host.
import { COOK, distance } from './layout.js';
import { PROPS, steps } from './mishaps.js';
import * as actor from './actor.js';
import { hurt } from './standin.js';
import { FAR_OFF } from './rundown.js';

export const TASTE = 6500, SMOKE = 3000, HOT = 7000, FEED = 3;
const PAUSE = 900, ARRIVE = 5500, ALONE = 3500; // so lange läuft der fremde Koch herein und rührt er
const PLANS = {
  3: [['prop', 'stir', 'prop'], ['stir', 'prop', 'prop']],
  4: [['prop', 'stir', 'prop', 'stir'], ['prop', 'prop', 'stir', 'prop'], ['stir', 'prop', 'prop', 'stir']],
  5: [['prop', 'stir', 'prop', 'stir', 'prop'], ['stir', 'prop', 'prop', 'stir', 'prop']],
};
const STIRS = ['Links herum rühren', 'Rechts herum rühren'];
const isProp = (item) => PROPS.some((x) => x.id === item);
const nameOf = (what) => PROPS.find((x) => x.id === what)?.name ?? STIRS[what.at(-1)];
const burning = (s) => s.mishaps.some((m) => m.type === 'fire');
const working = (st) => ['step', 'pause'].includes(st.phase);
export const needs = (st) => st.recipe[st.log.length];

export function start(ctx) {
  const { s, pick, shuffle, random } = ctx, n = s.players.length, stock = shuffle(PROPS.map((x) => x.id));
  const recipe = pick(PLANS[steps(ctx, [3, 4, 5])]).map((what) => (what === 'prop' ? stock.pop() : `stir${Math.floor(random() * 2)}`));
  s.stage = {
    kind: 'cooking', recipe, log: [], spot: COOK, who: null, marked: false, chef: null, hostStays: true, speaker: 'host', until: ctx.segment.until,
    time: Math.round((n === 1 ? 20_000 : n <= 4 ? 14_000 : 11_000) * ctx.tune.task), hot: 0, calm: 9000 + random() * 4000,
  };
  if (n >= 4) actor.call(ctx); else hire(ctx);
}
// Der Koch aus der Kantine kommt durch die Tür
function hire(ctx) {
  const { s } = ctx, st = s.stage;
  s.players.forEach((p) => { if (isProp(p.item)) p.item = null; });
  Object.assign(st, { chef: { from: s.t, until: FAR_OFF }, phase: 'wait', left: ARRIVE, total: ARRIVE, hostStays: true });
  ctx.speak('hostChef', Math.floor(ctx.random() * 2));
}
function step({ s }) {
  const st = s.stage, alone = st.chef && needs(st).startsWith('stir'), time = alone ? ALONE : st.time;
  Object.assign(st, { phase: 'step', left: time, total: time, alone, speaker: 'star' });
}
const next = (st, ok) => { st.log = [...st.log, ok]; Object.assign(st, { phase: 'pause', left: PAUSE, total: PAUSE }); };
function taste(st) { Object.assign(st, { phase: 'taste', left: TASTE, total: TASTE, hostStays: false, speaker: 'host', hot: 0, told: false }); }

export function tick(ctx, dt, frozen) {
  const { s } = ctx, st = s.stage;
  if (st.phase === 'done') return;
  // Nach dem letzten Schritt braucht es keinen Ersatz mehr
  if (st.phase !== 'taste' && actor.tick(ctx, dt, frozen, () => (needs(st) ? hire(ctx) : taste(st)))) return;
  if (frozen) return;
  if (st.phase !== 'taste' && burning(s)) return; // erst löschen
  st.left -= dt;
  if (st.phase === 'taste') {
    if (!st.told && st.left < TASTE - 2000) { st.told = true; verdict(ctx); }
    if (st.left <= 0) finish(ctx);
    return;
  }
  if (st.phase === 'wait') { if (st.left <= 0) step(ctx); return; }
  simmer(ctx, dt);
  // Der Schritt wartet auf die Crew, nur der fremde Koch rührt nach seiner Zeit selbst weiter
  if (st.phase === 'step') { if (st.alone && st.left <= 0) next(st, true); return; }
  if (st.left > 0) return;
  return st.log.length < st.recipe.length ? step(ctx) : taste(st);
}
// Der Topf wird immer wieder zu heiß, aber nicht mehr, sobald der letzte Schritt offen ist: Ein Feuer soll nicht in den Umbau brennen
function simmer(ctx, dt) {
  const st = ctx.s.stage;
  if (ctx.s.ad) return; // in der Werbepause wird der Herd nicht heiß
  if (!st.hot && ((st.calm -= dt) > 0 || st.log.length >= st.recipe.length - 1)) return;
  st.hot += dt;
  if (st.hot < HOT) return;
  relax(ctx);
  ctx.spawn('fire');
}
const relax = ({ s, random }) => Object.assign(s.stage, { hot: 0, calm: 12_000 + random() * 6000 });
function add(ctx, p, what) {
  const st = ctx.s.stage;
  if (st.phase !== 'step' || st.alone) return;
  if (what === needs(st)) { ctx.score(4); ctx.credit(p.id); ctx.say(`${nameOf(what)}: steht genau so im Rezept.`, true, 'cook'); return next(st, true); }
  ctx.slip(); ctx.score(-3);
  ctx.say(isProp(what) ? `wirft ${nameOf(what)} in den Topf. Das stand auf einer anderen Seite.` : 'rührt in die falsche Richtung. Die Suppe wird rückwärts.', false, 'silly', p.name);
}
function verdict(ctx) {
  const { s } = ctx, right = s.stage.log.filter(Boolean).length, great = right === s.stage.recipe.length, poor = right < 2;
  if (great) ctx.score(3);
  if (poor) { ctx.fail('Der Moderator probierte die Suppe und moderierte danach leiser.'); hurt(s, 'soup'); }
  ctx.say(great ? 'Der Moderator probiert und bittet um Nachschlag.' : poor ? 'Der Moderator probiert und schweigt.' : 'Der Moderator probiert und nickt vorsichtig.', !poor, 'taste');
  ctx.speak('hostTaste', (great ? 4 : poor ? 0 : 2) + Math.floor(ctx.random() * 2));
}
// Offen, solange der Schritt auf die Crew wartet (der fremde Koch ist nicht gemeint)
export function task({ stage: st }) {
  if (st.phase === 'call') return actor.callTask(st);
  if (st.phase === 'step' && !st.alone) return { left: st.left, total: st.total, name: `Rezept, Schritt ${st.log.length + 1}`, helper: 'der Kantinenkoch' };
  return null;
}
// Rettung: Der Koch fehlt, oder ein Schritt ist offen. Der Schritt gilt als verpasst, die Crew zahlt
export function rescue(ctx) {
  const st = ctx.s.stage;
  if (st.phase === 'call') return actor.callRescue(ctx, () => (needs(st) ? hire(ctx) : taste(st)));
  ctx.score(-6 * ctx.tune.bad);
  ctx.say(`Zu spät. Das Rezept wollte: ${nameOf(needs(st))}.`, false, 'cook');
  next(st, false);
  return { who: 'chef', x: COOK.x, z: COOK.z, text: 'Rein damit!' };
}
function finish({ s }) {
  const st = s.stage;
  if (st.chef) st.chef = { ...st.chef, until: s.t };
  Object.assign(st, { phase: 'done', who: null, marked: false });
}

export function act(ctx, p, name, i) {
  const { s } = ctx, st = s.stage, cook = actor.onMark(s) === p.id, near = distance(p, COOK) <= FEED;
  if (actor.act(ctx, p, name, () => step(ctx))) return true;
  if (!working(st)) return ['prop', 'feed', 'throw', 'stir', 'cool'].includes(name);
  if (name === 'prop') {
    const id = PROPS[i]?.id;
    if (id && !cook && p.item !== 'extinguisher' && !s.players.some((q) => q.item === id)) p.item = id;
    return true;
  }
  if (name === 'feed') { // dem Koch in die Hand, der fremde wirft es gleich hinein
    const q = s.players.find((x) => x.id === st.who);
    if (cook || !near || !isProp(p.item)) return true;
    if (st.chef) { if (st.phase === 'step' && !st.alone) { const what = p.item; p.item = null; add(ctx, p, what); } } else if (q && !q.item) { q.item = p.item; p.item = null; }
    return true;
  }
  if (name === 'throw') { if (cook && st.phase === 'step' && isProp(p.item)) { const what = p.item; p.item = null; add(ctx, p, what); } return true; }
  if (name === 'stir') { if (cook && (i === 0 || i === 1)) add(ctx, p, `stir${i}`); return true; }
  if (name === 'cool') {
    if (!cook && !(st.chef && near)) return true;
    if (!st.hot) { ctx.score(-1); ctx.say('dreht die Hitze herunter. Jetzt ist es Salat.', false, 'silly', p.name); } else ctx.credit(p.id);
    relax(ctx);
    return true;
  }
  return false;
}
export function end({ s }) { s.players.forEach((p) => { if (isProp(p.item)) p.item = null; }); }

// ---------- Texte für die Anzeige ----------
export function card(v, id, here) {
  const st = v.stage;
  if (st?.kind !== 'cooking' || ['call', 'done'].includes(st.phase)) return null;
  const cook = st.who === id, bar = Math.max(0, st.left / st.total), item = v.players.find((p) => p.id === id)?.item, has = isProp(item) && nameOf(item);
  if (st.phase === 'wait') return { key: 'chef', text: 'Der Koch aus der Kantine kommt gerade zur Tür herein.', bar };
  if (st.phase === 'taste') return { key: 'taste', text: 'Der Moderator probiert. Die Kameras müssen ihn zeigen!' };
  if (st.hot && here === 'booth') return { key: 'hot', kind: 'freeze', text: st.chef ? 'Der Topf zischt! Ruf ins Studio: Hitze runter!' : 'Der Topf zischt! Ruf dem Koch zu: Hitze runter!' };
  if (st.hot > SMOKE && here === 'studio') return { key: 'hot', kind: 'freeze', text: cook || st.chef ? 'Der Topf raucht! Dreh am Herd die Hitze runter!' : 'Der Topf raucht! Sag dem Koch, er soll die Hitze runterdrehen!' };
  const what = needs(st), text = here === 'booth' ? 'Hör auf den Topf. Wenn er zischt, muss jemand die Hitze runterdrehen.'
    : cook ? (has ? `Du hast: ${has}. Frag die Regie, ob das jetzt in den Topf gehört!` : 'Die Regie hat das Rezept. Frag, was als Nächstes kommt! Zutaten bringt dir das Studio.')
    : has ? `Du hast: ${has}. Bring es zum Koch!`
    : here === 'control' ? (!what || st.alone ? 'Das Rezept hängt rechts an der Wand. Sag schon mal an, was danach kommt!' : `Rezept, Schritt ${st.log.length + 1}: ${nameOf(what)}. ${isProp(what) ? 'Das Studio muss es bringen!' : 'Sag es dem Koch!'}`)
    : 'Der Koch braucht Zutaten aus dem Regal. Welche, weiß nur die Regie.';
  return { key: `cook${st.log.length}`, text, bar: st.phase === 'step' ? bar : undefined };
}
export const board = (st) => (st?.kind === 'cooking' && st.phase !== 'done' ? { title: 'Rezept', lines: st.recipe.map((what, i) => `${i < st.log.length ? (st.log[i] ? '✓' : '✗') : i === st.log.length ? '▸' : `${i + 1}.`} ${nameOf(what)}`) } : null);
