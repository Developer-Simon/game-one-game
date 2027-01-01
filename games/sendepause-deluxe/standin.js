// Einspringen: Der Moderator geht beleidigt hinaus, und jemand aus der Crew übernimmt den Tisch. Die Regie souffliert. Reine Regeln, läuft nur beim Host.
import { distance, HOST, roomOf } from './layout.js';
import { release } from './cameras.js';
import { segmentAt, showTime } from './rundown.js';
import { offAir } from './clip.js';
import { EMOTES } from '../../core/gestures/emotes.js';

export const CALL = 10_000, CUE = 4000, HINT = 2000, CUES = 5, LADY = 14_000, HANGS = 10_000;
const GAP = 900, WALK = 6000, REACH = 2.6, GREETING = 6000;
// Pannen, die den Moderator am Tisch brauchen
export const WITH_HOST = ['sneeze', 'curse', 'prop', 'fan', 'boss', 'applause'];
const MOMENTS = ['intro', 'change', 'finale'];
// why: Anlass. Dieselbe Reihenfolge wie hostOut in speech/lines.json
export const WHY = { mood: 'So nicht!', fan: 'Meine Locken!', soup: 'Mir ist schlecht …', fire: 'Meine Brauen!' };
export const TEXTS = [
  'Meine Damen und Herren, ▢!', 'Unser Moderator ist gerade ▢.', 'Das Wetter morgen wird eher ▢.', 'Bleiben Sie dran, denn gleich kommt ▢!',
  'Und dazu sage ich nur: ▢.', 'Unsere Quote ist heute ▢.', 'Ich mache das beruflich und ▢.', 'In meinem Text steht hier nur ▢.',
];

export const presenter = (s) => (s?.standin?.phase === 'play' ? s.standin.who : null);
// Verkraftet die Sendung noch einen Ausfall?
const room = (s) => s.outs < (s.plan.count >= 8 ? 2 : 1) && !s.standin;
export function plan({ s, random }) { s.leaving = random() < 1 / 3 ? { why: 'mood', at: random() * 0.8 * showTime(s.rundown) } : null; }
// Etwas hat ihn so gekränkt, dass er beim nächsten passenden Moment geht
export function hurt(s, why) { if (s.standins && room(s)) s.leaving = { why, at: s.t }; }

function fits(s) {
  const seg = segmentAt(s.rundown, s.t);
  return MOMENTS.includes(seg.id) && s.t > GREETING && s.host.at === 'desk' && !s.host.moving && !s.spot && !offAir(s.stage) && !s.ad
    && !(s.lady && s.t < s.lady.until + WALK) && !s.mishaps.some((m) => WITH_HOST.includes(m.type));
}
const enter = (st, phase, left) => Object.assign(st, { phase, left, total: left });
function cue(ctx) {
  const st = ctx.s.standin, last = st.emote;
  st.n++;
  st.emote = ctx.pick(EMOTES.map((_, i) => i).filter((i) => i !== last));
  st.gap = 0;
  st.left = st.total = Math.round(CUE * ctx.tune.task);
}
function comeBack(ctx) {
  const { s } = ctx, st = s.standin, right = st.log.filter(Boolean).length;
  st.who = null;
  s.speaker = 'host';
  enter(st, 'back', 0);
  st.grade = right >= 4 ? 2 : right >= 2 ? 1 : 0;
}

export function tick(ctx, dt) {
  const { s } = ctx, st = s.standin;
  if (!st) {
    if (!s.leaving || s.t < s.leaving.at || !room(s) || !fits(s)) return;
    const { why } = s.leaving;
    s.leaving = null;
    s.outs++;
    s.standin = { who: null, why, n: 0, log: [], texts: ctx.shuffle(TEXTS.map((_, i) => i)).slice(0, CUES), emote: null, gap: 0 };
    enter(s.standin, 'call', Math.round(CALL * ctx.tune.task));
    ctx.say('Der Moderator geht hinaus. Der Tisch ist leer, und wir sind live.', false, 'standin');
    ctx.speak('hostOut', Object.keys(WHY).indexOf(why));
    return;
  }
  if (st.phase === 'back') {
    if (s.host.at !== 'desk' || s.host.moving) return;
    ctx.speak('hostBack', st.grade * 2 + Math.floor(ctx.random() * 2));
    s.standin = null;
    return;
  }
  if (st.phase === 'play' && !s.players.some((p) => p.id === st.who)) return comeBack(ctx);
  if (st.gap > 0) { if ((st.gap -= dt) <= 0) { if (st.n < CUES) cue(ctx); else comeBack(ctx); } return; }
  // Der Tisch wartet auf die Crew: Ist die Zeit um, läuft sie einfach weiter (overtime.js)
  if ((st.left -= dt) > 0) return;
  if (st.phase === 'lady') comeBack(ctx);
}
const done = (st, ok) => { st.log = [...st.log, ok]; st.gap = GAP; };

export function act(ctx, p, name) {
  if (name !== 'table') return false;
  const { s } = ctx, st = s.standin;
  if (st?.phase !== 'call' || distance(p, HOST) > REACH || distance(s.host, HOST) < 1.2 || s.mishaps.some((m) => m.holder === p.id) || s.sets.some((k) => k.holders.some((h) => h.id === p.id))) return true;
  release(s, p.id);
  Object.assign(p, HOST, { item: null, y: 0, low: false });
  st.who = p.id;
  enter(st, 'play', Math.round(CUE * ctx.tune.task));
  cue(ctx);
  ctx.say('übernimmt die Moderation!', true, 'call', p.name);
  return true;
}
export function emoted(ctx, p, i) {
  const st = ctx.s.standin;
  if (presenter(ctx.s) !== p.id || st.gap > 0) return;
  const ok = i === st.emote;
  ctx.score(ok ? 3 : -2);
  if (ok) ctx.credit(p.id); else { ctx.slip('standin'); ctx.missed(); }
  ctx.say(ok ? 'trifft die Geste. Das wirkt fast wie gelernt.' : 'macht etwas ganz anderes. Zu Hause nicken sie trotzdem.', ok, ok ? 'standin' : 'silly', p.name);
  done(st, ok);
}
// Rettung: Niemand hinter dem Tisch (6), oder eine Geste bleibt aus (3). Frau Krawuttke setzt sich, die Geste gilt als verpasst
export function rescue(ctx) {
  const { s } = ctx, st = s.standin, help = { who: 'lady', x: HOST.x, z: HOST.z, text: 'Setzen Sie sich, ich mach das.' };
  if (st.phase === 'call') {
    ctx.score(-6 * ctx.tune.bad);
    ctx.fail('Minutenlang moderierte ein leerer Tisch. Er war gut vorbereitet.');
    ctx.say('Niemand übernimmt. Frau Krawuttke seufzt und macht es selbst.', false, 'standin');
    s.lady = { from: s.t, until: s.t + LADY, talk: s.lady?.talk ?? 0, table: true };
    enter(st, 'lady', LADY);
    return help;
  }
  ctx.score(-3 * ctx.tune.bad);
  ctx.say('schaut stumm in die Kamera. Es wirkt fast wie Absicht.', false, 'silly', s.players.find((p) => p.id === st.who)?.name);
  done(st, false);
  return help;
}
// Wer spricht: null, solange der Moderator selbst redet oder unterwegs ist
export const speaker = (s) => (s.standin?.phase === 'play' || (s.standin?.phase === 'lady' && s.t > s.lady.from + WALK) ? 'sub' : null);
export const empty = (s) => !!s.standin && !speaker(s); // am Tisch steht gerade niemand

// ---------- Texte für die Anzeige ----------
export const lineNow = (v) => { const st = v?.standin; return st?.phase === 'play' ? TEXTS[st.texts[st.n - 1]].replace('▢', st.gap > 0 && st.log.at(-1) ? EMOTES[st.emote].icon : '▢') : ''; };
// Sitzt niemand in der Regie, hilft der Teleprompter, aber spät
export const prompted = (v) => { const st = v?.standin; return st?.phase === 'play' && !(st.gap > 0) && st.left < st.total - HINT && !v.players.some((p) => p.id !== st.who && roomOf(p.x, p.z) === 'control') ? EMOTES[st.emote] : null; };
export function card(v, id, here) {
  const st = v.standin;
  if (!st || st.phase === 'back') return null;
  const bar = Math.max(0, st.left / st.total);
  if (st.phase === 'call') return { key: 'standin', kind: 'freeze', bar, text: 'Der Moderator ist weg! Jemand muss sich hinter den Tisch stellen (E)!' };
  if (st.phase === 'lady') return { key: 'standinLady', text: 'Frau Krawuttke moderiert. Die Kameras müssen sie am Tisch zeigen!' };
  const e = EMOTES[st.emote], name = v.players.find((p) => p.id === st.who)?.name, help = prompted(v), key = `standin${st.n}`, count = `${st.n} von ${CUES}`;
  if (id === st.who) return { key, bar: st.gap > 0 ? undefined : bar, kind: 'freeze', text: st.gap > 0 ? lineNow(v) : help ? `${lineNow(v)} Auf dem Teleprompter steht: ${e.icon} ${e.name} (Taste ${st.emote + 1})` : `${lineNow(v)} Die Regie weiß, welche Geste hier fehlt. Mach sie mit den Tasten 1 bis 6!` };
  if (here === 'control') return { key, bar: st.gap > 0 ? undefined : bar, text: st.gap > 0 ? `${name} hat ${st.log.at(-1) ? 'es getroffen' : 'es vergeigt'}.` : `Sag ${name} die Geste an (${count}): ${e.icon} ${e.name}` };
  return { key: 'standinPlay', text: `${name} moderiert! Die Regie sagt die Gesten an, eine Kamera muss den Tisch zeigen.` };
}
// Offen, solange der Tisch leer ist oder eine Geste auf die Antwort wartet
export function task({ standin: st }) {
  if (st?.phase === 'call') return { left: st.left, total: st.total, name: 'der Moderatortisch', helper: 'Frau Krawuttke' };
  if (st?.phase === 'play' && !(st.gap > 0)) return { left: st.left, total: st.total, name: 'die Geste am Tisch', helper: 'Frau Krawuttke' };
  return null;
}
