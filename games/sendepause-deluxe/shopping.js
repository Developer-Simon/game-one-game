// Teleshopping: Die Regie kennt die Beschreibung, der Träger den Preis. Reine Regeln, läuft nur beim Host.
import { PROPS, steps } from './mishaps.js';
import * as actor from './actor.js';

const OFFERS = {
  duck: ['Schwimmt, quietscht, hat keinen Abschluss.', 'Der ideale Partner für einsame Badewannen.'],
  fish: ['Riecht nur bei Sonne. Und bei Regen.', 'Hört gut zu und sagt nichts. Seit Dienstag.'],
  crown: ['Für alle, die zu Hause nichts zu sagen haben.', 'Echtes Goldimitat, passt auf fast jeden Dickkopf.'],
  pineapple: ['Stachelig, süß und nicht für Pizza zugelassen.', 'Trägt die Haare besser als unser Moderator.'],
};
const PRICES = ['4,99 €', '9,49 €', '19,95 €', '49,99 €', '99 €', '499 €', '1.299 €'];
const PAUSE = 2000;
const isProp = (item) => PROPS.some((x) => x.id === item);
const clear = (s) => s.players.forEach((p) => { if (isProp(p.item)) p.item = null; });

function offer({ s, pick, shuffle }) {
  const st = s.stage, want = st.order[st.n], prices = shuffle(PRICES);
  const tags = Object.fromEntries(PROPS.map((x, i) => [x.id, prices[i]]));
  const others = shuffle(PROPS.filter((x) => x.id !== want)).slice(0, 2).map((x) => tags[x.id]);
  Object.assign(st, { n: st.n + 1, phase: 'offer', left: st.total, want, text: pick(OFFERS[want]), tags, options: shuffle([tags[want], ...others]), delivered: false, carrier: null, lockedUntil: 0 });
}
function close({ s }) {
  clear(s);
  Object.assign(s.stage, s.stage.n < s.stage.count ? { phase: 'pause', left: PAUSE } : { phase: 'done', left: 0 });
}

export function start(ctx) {
  const { s, shuffle } = ctx, fewer = s.players.length <= 2, count = steps(ctx, [2, 3, 4], fewer);
  s.stage = { kind: 'shopping', count, n: 0, total: Math.round((fewer ? 25_000 : 17_000) * ctx.tune.task), order: shuffle(PROPS.map((x) => x.id)) };
  if (ctx.acting && s.players.length >= 6 && ctx.random() < 0.5) { s.stage.count = 2; actor.call(ctx); } else offer(ctx); // der Aufruf kostet Zeit
}
export function tick(ctx, dt, frozen) {
  const st = ctx.s.stage;
  if (actor.tick(ctx, dt, frozen, (c, called) => called && offer(c))) return;
  if (frozen || st.phase === 'done') return;
  st.left -= dt;
  if (st.phase === 'pause' && st.left <= 0) offer(ctx); // ein offenes Angebot läuft nicht ab, es wartet auf die Crew
}
// Offen, solange ein Angebot auf den Verkauf wartet oder der Verkäufer fehlt
export function task({ stage: st }) {
  if (st.phase === 'call') return actor.callTask(st);
  if (st.phase === 'offer') return { left: st.left, total: st.total, name: `Angebot ${st.n}`, helper: 'Frau Krawuttke' };
  return null;
}
// Rettung: Niemand ruft an, das Angebot wird geschlossen. Der Kauf fehlt, die Crew zahlt
export function rescue(ctx) {
  const st = ctx.s.stage;
  if (st.phase === 'call') return actor.callRescue(ctx, (c, called) => called && offer(c));
  ctx.score(-12 * ctx.tune.bad);
  ctx.fail('Beim Teleshopping kaufte niemand etwas, auch nicht aus Mitleid.');
  ctx.say('Niemand ruft an. Der Ladenhüter bleibt im Regal.', false, 'shop');
  close(ctx);
  const { x, z } = actor.JOBS.shopping.spot;
  return { who: 'lady', x, z, text: 'Nehm ich. Was kostet das?' };
}
export function act(ctx, p, name, i) {
  const { s, score, say } = ctx, st = s.stage;
  if (actor.act(ctx, p, name, () => offer(ctx))) return true;
  if (st.phase !== 'offer') return false;
  if (name === 'prop') {
    const id = PROPS[i]?.id;
    if (id && !st.delivered && p.item !== 'extinguisher' && !s.players.some((q) => q.item === id)) { p.item = id; st.carrier = p.id; }
    return true;
  }
  if (name === 'host') {
    if (!isProp(p.item) || st.delivered) return true;
    if (p.item === st.want) { st.delivered = true; st.carrier = p.id; } else { ctx.slip(); score(-3); say('bringt das falsche Produkt. Er verkauft es fast trotzdem.', false, 'silly', p.name); }
    p.item = null;
    return true;
  }
  if (name === 'price') {
    if (!st.delivered || s.t < st.lockedUntil || !st.options[i]) return true;
    if (st.options[i] === st.tags[st.want]) {
      score(7);
      for (const id of new Set([p.id, st.carrier])) ctx.credit(id);
      say('Verkauft! Drei Anrufer, einer davon hat sich nicht verwählt.', true, 'shop');
      close(ctx);
    } else { ctx.slip(); score(-3); st.lockedUntil = s.t + 3000; say('blendet den falschen Preis ein. Die Rechtsabteilung schwitzt.', false, 'silly', p.name); }
    return true;
  }
  return false;
}
export function end(ctx) { clear(ctx.s); }

// ---------- Texte für die Anzeige ----------
export function card(v, id, here) {
  const st = v.stage;
  if (st?.kind !== 'shopping' || st.phase !== 'offer') return null;
  const product = PROPS.find((p) => p.id === v.players.find((q) => q.id === id)?.item), star = st.marked;
  const text = star && st.who === id ? (st.delivered ? `Der Preis ist ${st.tags[st.want]}. Preis das Produkt an und ruf der Regie den Preis zu!` : 'Du verkaufst gleich etwas. Was, weiß nur die Regie. Rede so lange weiter!')
    : product ? (star ? `Du hast: ${product.name}. Bring es zum Verkäufer, wenn die Regie es sucht!` : `${product.name}: ${st.tags[product.id]}. Merk dir den Preis und bring das dem Moderator, wenn die Regie es sucht!`)
    : !star && st.delivered && st.carrier === id ? `Der Preis ist ${st.tags[st.want]}. Ruf ihn der Regie zu!`
    : here === 'control' ? (st.delivered ? `Das Produkt ist da. Frag ${star ? 'den Verkäufer ' : ''}nach dem Preis und drück den richtigen Knopf rechts an der Wand!` : `Gesucht: „${st.text}“ Sag es dem Studio!`)
    : here === 'studio' && !st.delivered ? `Der ${star ? 'Verkäufer braucht' : 'Moderator verkauft'} etwas aus dem Regal zwischen den Türen. Was, weiß nur die Regie.` : null;
  return text && { key: `shop${st.n}`, text, bar: Math.max(0, st.left / st.total) };
}
