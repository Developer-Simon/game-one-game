// Studiogast aus der Crew: Aufruf, Sessel, Auftritt. Frau Krawuttke kommt bei kleiner Crew und springt sonst ein. Reine Regeln.
import { distance, GUEST, GUEST_OUT } from './layout.js';
import { cast } from './cast.js';
import * as quiz from './quiz.js';
import * as magic from './magic.js';
import * as tower from './tower.js';
import * as juggle from './juggle.js';

export const ACTS = { quiz, magic, tower, juggle };
export const ACT_NAMES = { quiz: 'Kreuzverhör', magic: 'Zaubertrick', tower: 'Turm bauen', juggle: 'Jonglieren' };
export const CALL = 15_000;
const CLOSING = 5000; // so lange vor Schluss ist der Auftritt vorbei
const DUTY = { control: 'die Regie', booth: 'den Ton', crowd: 'das Publikum' };
export const onChair = (s) => (s?.stage?.kind === 'guest' && s.stage.seated ? s.stage.who : null);

export function start(ctx, seg) {
  const { s, pick, random } = ctx;
  s.lady = null;
  const names = Object.keys(ACTS).filter((a) => (s.acts ? s.acts.includes(a) : !s.plan.acts.includes(a)));
  if (s.players.length < 3 || ctx.forced === null || !names.length) { s.lady = { from: seg.from, until: seg.until, talk: s.talks++ }; return; }
  const [p] = cast(ctx, 1), fresh = names.filter((a) => a !== s.lastAct);
  const act = ctx.forced ?? pick(fresh.length ? fresh : names);
  s.lastAct = act;
  s.stage = { kind: 'guest', act, who: p.id, phase: 'call', seated: false, left: Math.round(CALL * ctx.tune.task), total: Math.round(CALL * ctx.tune.task), until: seg.until - CLOSING, speaker: 'host' };
  ctx.say('ist heute der Studiogast!', true, 'call', p.name);
  ctx.speak('hostCall', Math.floor(random() * 4));
}
function finish({ s }) {
  const st = s.stage, p = s.players.find((q) => q.id === st.who);
  if (st.seated && p) Object.assign(p, GUEST_OUT);
  s.players.forEach((q) => { if (q.item !== 'extinguisher') q.item = null; });
  Object.assign(st, { phase: 'done', seated: false, who: null, speaker: 'host' });
}
export function tick(ctx, dt, frozen) {
  const { s } = ctx, st = s.stage;
  if (frozen || ['sub', 'done'].includes(st.phase)) return;
  if (!s.players.some((p) => p.id === st.who)) { // er hat das Spiel verlassen
    if (st.phase === 'call' && st.left < 0) return sub(ctx); // im Überziehen springt Frau Krawuttke ein
    return finish(ctx);
  }
  if (st.phase === 'call') { st.left -= dt; return; } // er kommt, solange er im Spiel ist
  ACTS[st.act].tick(ctx, dt);
  if (st.over) finish(ctx);
}
// Frau Krawuttke übernimmt den Sessel. Der Text sagt, warum
function sub(ctx, text = 'Der Gast geht. Zum Glück stand Frau Krawuttke schon im Flur.') {
  const { s } = ctx, st = s.stage;
  ctx.say(text, false, 'call');
  ctx.speak('hostMissing', Math.floor(ctx.random() * 2));
  s.lady = { from: s.t, until: st.until + CLOSING, talk: s.talks++ };
  Object.assign(st, { phase: 'sub', who: null });
}
// Rettung: In der Show entscheidet der Auftritt selbst. Sonst kommt der Gast nicht, und Frau Krawuttke setzt sich
export function rescue(ctx) {
  const { s } = ctx, st = s.stage;
  if (st.phase === 'show') return ACTS[st.act].rescue(ctx);
  ctx.score(-6 * ctx.tune.bad);
  sub(ctx, 'Der Gast kommt nicht. Zum Glück stand Frau Krawuttke schon im Flur.');
  return { who: 'lady', x: GUEST.x, z: GUEST.z, text: 'Ich war eh im Flur.' };
}
// Offen, solange der Gast nicht im Sessel sitzt oder die Show auf der Bühne läuft (dann die Aufgabe des Auftritts)
export function task(s) {
  const st = s.stage;
  if (st.phase === 'call') return { left: st.left, total: st.total, name: 'der Studiogast', helper: 'Frau Krawuttke' };
  return st.phase === 'show' ? ACTS[st.act].task(s) : null;
}
export function act(ctx, p, name, i, value) {
  const st = ctx.s.stage;
  if (name === 'chair') {
    if (st.phase !== 'call' || p.id !== st.who || distance(p, GUEST) > 2.4) return true;
    Object.assign(st, { phase: 'show', seated: true });
    Object.assign(p, { x: GUEST.x, z: GUEST.z + 0.17, y: 0, low: false });
    ACTS[st.act].start(ctx);
    return true;
  }
  return st.phase === 'show' && ACTS[st.act].act(ctx, p, name, i, value);
}
export function emoted(ctx, p) { const st = ctx.s.stage; if (st?.phase === 'show') ACTS[st.act].emoted?.(ctx, p); }
export function end(ctx) {
  const st = ctx.s.stage;
  if (st.phase === 'show') ACTS[st.act].end(ctx);
  if (['call', 'show'].includes(st.phase)) finish(ctx);
}

// ---------- Texte für die Anzeige ----------
export function card(v, id, here) {
  const st = v.stage;
  if (st?.kind !== 'guest') return null;
  const bar = Math.max(0, st.left / st.total);
  if (st.phase === 'show') { const text = ACTS[st.act].card(v, id, here); return text && { key: `show${st.act}${st.n ?? ''}`, text, bar }; }
  if (st.phase !== 'call') return null;
  if (id === st.who) return { key: 'call', text: 'Du bist der Studiogast! Ab in den türkisen Sessel links neben dem Tisch!', kind: 'freeze', bar };
  const i = v.players.findIndex((p) => p.id === st.who), next = v.players[(i + 1) % v.players.length], name = v.players[i]?.name;
  return { key: 'call', bar, text: next.id === id ? `${name} wird Studiogast. Übernimm so lange ${v.players[i].posts.map((o) => DUTY[o]).join(' und ') || 'seine Arbeit'}!` : `${name} wird Studiogast und muss in den Sessel.` };
}
// Was in der Regie auf der Tafel steht: { title, lines } oder null
export const board = (st) => (st?.kind === 'guest' && st.phase === 'show' ? ACTS[st.act].board?.(st) ?? null : null);
