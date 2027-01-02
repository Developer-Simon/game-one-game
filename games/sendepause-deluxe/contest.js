// Quiz: Zwei Kandidaten am Pult, die Regie kennt nur das richtige Zeichen, der Rest sagt mit Emotes heimlich vor. Reine Regeln, läuft nur beim Host.
import { DESKS, distance } from './layout.js';
import { cast, rotate } from './cast.js';
import { EMOTES } from '../../core/gestures/emotes.js';
import { inShot } from './spot.js';
import { FAR_OFF } from './rundown.js';
import { steps } from './mishaps.js';

// Dieselbe Reihenfolge wie hostContest in speech/lines.json
export const QUESTIONS = [
  { text: 'Was macht der Pförtner um Mitternacht?', answers: ['Er bügelt', 'Er kündigt', 'Er heißt dann Gisela'] },
  { text: 'Warum klatscht das Publikum?', answers: ['Aus Versehen', 'Wegen der Mücken', 'Ihm ist kalt'] },
  { text: 'Wie begrüßt man einen Kaktus?', answers: ['Aus der Ferne', 'Mit Nachnamen', 'Er fängt an'] },
  { text: 'Was macht eine Gurke beruflich?', answers: ['Salat', 'Beratung', 'Sie ist krank'] },
  { text: 'Wer hat den Käse erfunden?', answers: ['Eine müde Kuh', 'Der Zufall', 'Niemand gibt es zu'] },
  { text: 'Was sagt eine Ziege am Telefon?', answers: ['Falsch verbunden', 'Mäählbox', 'Sie legt auf'] },
  { text: 'Wohin gehen Socken in der Waschmaschine?', answers: ['Nach Belgien', 'In die Politik', 'Zu ihrer Ex'] },
  { text: 'Wie lange dauert ein Moment?', answers: ['Zwölf Minuten', 'Kommt drauf an', 'Er ist schon vorbei'] },
  { text: 'Was ist das Gegenteil von Suppe?', answers: ['Treppe', 'Trockener Teller', 'Dienstag'] },
  { text: 'Warum trägt der Moderator eine Krawatte?', answers: ['Sie trägt ihn', 'Als Lesezeichen', 'Gegen Wölfe'] },
  { text: 'Was passiert, wenn man im Fahrstuhl springt?', answers: ['Er springt zurück', 'Es wird Montag', 'Man muss bezahlen'] },
  { text: 'Wer wohnt im Kühlschrank und macht das Licht aus?', answers: ['Jürgen', 'Ein Beamter', 'Die Butter'] },
];
export const LADY = 'lady', CALL = 12_000, SHOWN = 2500, FAR = 9, AHEAD = 0.45;
export const DESK_NAMES = ['blaue', 'orange'];
const PAUSE = 2500, REACH = 3000, LETTERS = ['A', 'B', 'C'];
const nameOf = (s, id) => (id === LADY ? 'Frau Krawuttke' : s.players.find((p) => p.id === id)?.name ?? 'Niemand');
const isOn = (st) => st?.kind === 'contest' && st.phase !== 'done';

// An welchem Pult jemand steht, sonst -1
export const deskOf = (s, id) => (isOn(s?.stage) ? s.stage.who.findIndex((w, k) => w === id && s.stage.ready[k]) : -1);
export const atDesk = (s, id) => deskOf(s, id) >= 0;

export function start(ctx, seg) {
  const { s, shuffle } = ctx, n = s.players.length, list = cast(ctx, n >= 4 ? 2 : 1);
  const few = n <= 4, call = Math.round(CALL * ctx.tune.task);
  const who = [list[0]?.id ?? null, list[1]?.id ?? LADY];
  s.lady = who[1] === LADY ? { from: s.t, until: FAR_OFF, desk: 1 } : null;
  s.stage = {
    kind: 'contest', phase: 'call', who, ready: who.map((id) => id === LADY), until: seg.until, points: [0, 0], left: call, total: call,
    n: 0, count: steps(ctx, [2, 3, 4], few), time: Math.round((few ? 21_000 : 14_000) * ctx.tune.task), order: rotate(shuffle, QUESTIONS.map((_, i) => i), s.asked),
  };
  ctx.say(list.length > 1 ? `und ${list[1].name} treten im Quiz an!` : 'tritt gegen Frau Krawuttke an!', true, 'call', list[0].name);
}
// Frau Krawuttke springt ein, aber nur einmal. Danach bleibt ein Pult leer, und ein leeres Pult ist für die Frage aus
function replace(ctx, k) {
  const { s } = ctx, st = s.stage, free = !st.who.includes(LADY);
  st.who = st.who.map((w, i) => (i !== k ? w : free ? LADY : null));
  st.ready = st.ready.map((r, i) => (i === k ? free : r));
  st.points = st.points.map((n, i) => (i === k ? 0 : n)); // sie fängt bei null an
  if (free) s.lady = { from: s.t, until: FAR_OFF, desk: k };
  if (st.phase === 'ask' && !free) { st.out = st.out.map((o, i) => o || i === k); if (st.out.every(Boolean)) rest(ctx, null); }
}
function sign(ctx) { const st = ctx.s.stage; st.sign = ctx.pick(EMOTES.map((_, i) => i).filter((i) => i !== st.sign)); st.shows = []; }
function ask(ctx) {
  const st = ctx.s.stage;
  Object.assign(st, { q: st.order[st.n], n: st.n + 1, phase: 'ask', left: st.time, total: st.time, right: Math.floor(ctx.random() * 3), lit: [null, null], by: [null, null], out: st.who.map((w) => !w), result: null, reach: REACH });
  ctx.s.asked = [...(ctx.s.asked ?? []).filter((i) => i !== st.q), st.q]; // fragt erst alles andere, bevor sie wiederkommt
  sign(ctx);
  ctx.speak('hostContest', st.q);
}
function rest(ctx, k) {
  const st = ctx.s.stage;
  Object.assign(st, { phase: 'pause', left: PAUSE, total: PAUSE, result: k, shows: [] });
  if (k !== null) return ctx.speak('hostRight', Math.floor(ctx.random() * 3));
  ctx.missed();
  ctx.score(-9 * ctx.tune.bad);
  ctx.fail('Beim Quiz wusste niemand etwas. Zu Hause wusste es jeder.');
  ctx.say(`Niemand weiß es. Richtig war: ${QUESTIONS[st.q].answers[st.right]}.`, false, 'quiz');
  ctx.speak('hostWrong', Math.floor(ctx.random() * 3));
}
function reply(ctx, k, i) {
  const { s } = ctx, st = s.stage, name = nameOf(s, st.who[k]), lady = st.who[k] === LADY;
  if (i === st.right) {
    st.points = st.points.map((n, j) => n + (j === k));
    ctx.score(lady ? 2 : 7);
    if (!lady) { ctx.credit(st.who[k]); if (st.by[k]) ctx.credit(st.by[k]); }
    ctx.say(`weiß es: ${QUESTIONS[st.q].answers[i]}. Woher, will keiner wissen.`, true, 'quiz', name);
    return rest(ctx, k);
  }
  st.out = st.out.map((o, j) => o || j === k);
  if (!lady) { ctx.slip(); ctx.score(-3); }
  ctx.say(`liegt daneben: ${QUESTIONS[st.q].answers[i]}.`, false, 'silly', name);
  if (st.out.every(Boolean)) rest(ctx, null);
}
// Rettung: Ein Kandidat kommt nicht ans Pult (4 je Pult), oder die Frage bleibt offen (9). Frau Krawuttke springt ein
export function rescue(ctx) {
  const { s } = ctx, st = s.stage;
  if (st.phase === 'call') {
    const late = st.who.map((id, k) => k).filter((k) => st.who[k] && !st.ready[k]);
    for (const k of late) {
      ctx.score(-4 * ctx.tune.bad);
      ctx.say('kommt nicht ans Pult. Frau Krawuttke hat ohnehin gerade Zeit.', false, 'call', nameOf(s, st.who[k]));
      replace(ctx, k);
    }
    return { who: 'lady', x: DESKS[late[0]].x, z: DESKS[late[0]].z, text: 'Ich spiele mit!' };
  }
  rest(ctx, null); // schließt die Frage: Kosten, Schlagzeile und Pause stehen in rest
  return { who: 'lady', x: DESKS[0].x, z: DESKS[0].z, text: 'Das weiß doch jeder!' };
}
// Frau Krawuttke wartet, bis die Zeit um ist, oder bis beide Menschen raus sind
const humansOut = (st) => st.who.every((w, j) => w === LADY || st.out[j]);
function finish(ctx) {
  const { s } = ctx, st = s.stage, [a, b] = st.points, best = a === b ? null : st.who[a > b ? 0 : 1];
  st.phase = 'done';
  if (s.lady) s.lady = { ...s.lady, until: s.t };
  s.mood = Math.min(1, s.mood + 0.3);
  s.master = best ? `Quizmeister: ${nameOf(s, best)} mit ${Math.max(a, b)} von ${st.n} Punkten.` : 'Quizmeister: die Ziege, wegen Gleichstand.';
  ctx.say(best ? 'ist Quizmeister!' : 'Gleichstand! Damit gewinnt die Ziege.', true, 'quiz', best && nameOf(s, best));
}

const sees = (p, q) => {
  const d = distance(p, q), off = Math.atan2(p.x - q.x, p.z - q.z) - p.yaw; // yaw 0 schaut nach -z
  return d <= FAR && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) <= AHEAD;
};
// Wer einem Vorsager zusieht, bekommt eine Antwort auf sein Pult. Ob sie stimmt, sieht er nicht
function whisper(ctx) {
  const { s } = ctx, st = s.stage;
  st.shows = st.shows.filter((x) => x.until > s.t && s.players.some((p) => p.id === x.id));
  st.who.forEach((id, k) => {
    const p = s.players.find((q) => q.id === id);
    if (!p || st.out[k]) return;
    for (const x of st.shows) {
      if (x.seen.includes(k) || !sees(p, s.players.find((q) => q.id === x.id))) continue;
      x.seen = [...x.seen, k];
      const good = x.emote === st.sign;
      st.lit = st.lit.map((l, j) => (j === k ? (good ? st.right : ctx.pick([0, 1, 2].filter((i) => i !== st.right))) : l));
      st.by = st.by.map((b, j) => (j === k ? (good ? x.id : null) : b));
    }
  });
}
export function tick(ctx, dt, frozen) {
  const { s } = ctx, st = s.stage;
  if (st.phase === 'done') return;
  st.who.forEach((id, k) => { if (id && id !== LADY && !s.players.some((p) => p.id === id)) replace(ctx, k); }); // er hat das Spiel verlassen
  if (frozen) { for (const x of st.shows ?? []) x.until += dt; return; }
  st.left -= dt;
  if (st.phase === 'call') { if (st.who.every((id, k) => !id || st.ready[k])) ask(ctx); return; } // wartet, bis alle am Pult stehen
  if (st.phase === 'pause') { if (st.left <= 0) { if (st.n < st.count) ask(ctx); else finish(ctx); } return; }
  whisper(ctx);
  const k = st.who.indexOf(LADY);
  if (k >= 0 && !st.out[k]) {
    if (!s.ad && (st.left <= 0 || humansOut(st))) st.reach -= dt; // in der Werbepause antwortet niemand
    if (st.reach <= 0) reply(ctx, k, ctx.random() < 0.5 ? st.right : (st.right + 1) % 3);
  }
}
export function act(ctx, p, name, i) {
  const st = ctx.s.stage, k = st.who.indexOf(p.id);
  if (name === 'desk') {
    if (st.phase === 'call' && k >= 0 && !st.ready[k] && distance(p, DESKS[k]) < 2.2) {
      st.ready = st.ready.map((r, j) => r || j === k);
      Object.assign(p, DESKS[k], { y: 0, low: false, item: null });
    }
    return true;
  }
  if (name !== 'answer') return false;
  if (st.phase === 'ask' && k >= 0 && st.ready[k] && !st.out[k] && [0, 1, 2].includes(i)) reply(ctx, k, i);
  return true;
}
export function emoted(ctx, p, emote) {
  const { s } = ctx, st = s.stage;
  if (st.phase !== 'ask' || st.who.includes(p.id) || s.spot?.who === p.id) return;
  if (!p.low && inShot(s, p)) {
    ctx.score(-4);
    ctx.say('sagt vor, und zwar im Bild. Die Regie bekommt ein neues Zeichen.', false, 'silly', p.name);
    return sign(ctx);
  }
  st.shows = [...st.shows.filter((x) => x.id !== p.id), { id: p.id, emote, until: s.t + SHOWN, seen: [] }];
}
// Nur aufräumen, ohne Punkte
export function end({ s }) {
  const st = s.stage;
  if (st.phase === 'done') return;
  st.phase = 'done';
  if (s.lady) s.lady = { ...s.lady, until: s.t };
}
// Offen, solange die Kandidaten nicht am Pult stehen und solange eine Frage niemand beantwortet
export function task({ stage: st }) {
  if (!isOn(st)) return null;
  if (st.phase === 'call') return { left: st.left, total: st.total, name: 'die Kandidaten', helper: 'Frau Krawuttke' };
  if (st.phase === 'ask') return { left: st.left, total: st.total, name: `Frage ${st.n}`, helper: 'Frau Krawuttke' };
  return null;
}

// ---------- Texte für die Anzeige ----------
export function card(v, id, here) {
  const st = v.stage;
  if (!isOn(st)) return null;
  const k = st.who.indexOf(id), bar = Math.max(0, st.left / st.total);
  if (st.phase === 'call') {
    if (k >= 0) return st.ready[k] ? { key: 'contest', text: 'Du stehst am Pult. Gleich kommt die erste Frage.', bar } : { key: 'contest', kind: 'freeze', text: `Du bist Kandidat! Ab hinter das ${DESK_NAMES[k]} Pult rechts neben dem Tisch!`, bar };
    const names = st.who.filter((w) => w && w !== LADY).map((w) => nameOf(v, w));
    return { key: 'contest', text: `${names.join(' und ') || 'Frau Krawuttke'} ${names.length > 1 ? 'treten' : 'tritt'} im Quiz an. Übernehmt so lange die Arbeit!`, bar };
  }
  const key = `contest${st.n}`, { text, answers } = QUESTIONS[st.q];
  if (st.phase === 'pause') return { key, text: `Richtig war ${LETTERS[st.right]}: ${answers[st.right]}. Es steht ${st.points.join(' zu ')}.`, bar };
  if (k >= 0) {
    const hint = st.out[k] ? 'Leider falsch, du bist raus für diese Frage.' : st.lit[k] === null ? 'Schau dich um: Wer gibt dir ein Zeichen?' : `Auf deinem Pult leuchtet ${LETTERS[st.lit[k]]}.`;
    return { key, text: `${text} ${answers.map((a, i) => `${LETTERS[i]}: ${a}`).join(', ')}. ${hint}`, bar };
  }
  const e = EMOTES[st.sign];
  return { key, bar, text: here === 'control' ? `Das richtige Zeichen ist ${e.icon} ${e.name}. Ruf es ins Studio und halte die Kamera von den Vorsagern weg!`
    : 'Frag die Regie nach dem Zeichen und zeig es einem Kandidaten, der dich ansieht. Nicht im laufenden Bild, oder geduckt (C)!' };
}
export const board = (st) => (isOn(st) && st.phase === 'ask' ? { title: 'Quiz: Vorsagen', lines: [`Zeichen: ${EMOTES[st.sign].name}`, `Taste ${st.sign + 1}`] } : null);
