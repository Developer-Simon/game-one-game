// Außenreporter: Zwei aus der Crew melden sich von der Straße vor der Tür. Reine Regeln, läuft nur beim Host.
import { CAM_RACK, CASE, distance, FIELD_HOME, isStreet, PASSERS, PRANK, WAY_OUT } from './layout.js';
import { cast } from './cast.js';
import { steps } from './mishaps.js';
import { FIELD, framed, inFrame, track, zoomField } from './cameras.js';

export const CALL = 26_000, FIND = 7000, ASK = 2600, ANSWER = 4200, SWITCH = 3000, BUS = 5000, PRANK_TIME = 8000;
const PAUSE = 1200, REPLY = 5400, NEAR = 2, FAR = 3, TAKE = 2.6, SHOO = 2.8, SEEN = 2500, ROAR = 0.6, SLOPE = 700, STROLL = 1.9;
export const LADY = 'lady', GEAR = ['mic', 'cam'];
// Wer auf der Straße steht. voice: Frau, Mann, Jugendlicher. Je Stimme drei Antworten, dieselbe Reihenfolge wie street in speech/lines.json
export const PEOPLE = [
  { text: 'die Frau mit dem roten Hut', voice: 0, hat: 'red' }, { text: 'die Frau mit dem grünen Hut', voice: 0, hat: 'green' },
  { text: 'der Mann mit dem roten Hut', voice: 1, hat: 'red' }, { text: 'der Mann mit dem gelben Hut', voice: 1, hat: 'yellow' },
  { text: 'der Junge mit der grünen Mütze', voice: 2, hat: 'green' }, { text: 'der Junge mit der gelben Mütze', voice: 2, hat: 'yellow' },
];
export const QUESTIONS = ['Kennen Sie unseren Sender?', 'Was halten Sie vom Moderator?', 'Was wünschen Sie sich im Programm?'];
export const ANSWERS = [
  ['Nein. Ich wollte nur zum Bus.', 'Der Herr mit den Haaren? Furchtbar.', 'Mehr Pausen. Und zwar längere.'],
  ['Ja, leider. Meine Fernbedienung ist weg.', 'Der schuldet mir noch zwanzig Euro.', 'Fußball. Oder einfach das Testbild.'],
  ['Ist das so was wie Radio?', 'Meine Oma findet den süß.', 'Mach mal was mit Explosionen, Digga.'],
];
const VOICES = 4;
export const FIELD_POOLS = ['street', 'ask', 'askLady']; // Sätze von draußen
export const GRUMBLE = 'Ich? Ich warte nur auf den Bus.';

const st0 = (s) => (s?.stage?.kind === 'outside' ? s.stage : null);
export const onAir = (s) => ['find', 'talk', 'pause'].includes(st0(s)?.phase); // die Regie muss auf Kamera 4 sein
export const crew = (s) => (st0(s) ? [st0(s).rep, st0(s).op].filter((id) => id && id !== LADY) : []);
export const doorOpen = (s) => !!st0(s); // solange draußen gedreht wird, steht die Studiotür offen
const player = (s, id) => s.players.find((p) => p.id === id);
// Wo steht, wer das Mikro hält?
export const reporter = (s) => { const st = st0(s); return !st ? null : st.rep === LADY ? st.lady : player(s, st.rep) ?? null; };
const enter = (st, phase, left) => Object.assign(st, { phase, left, total: left });

export function start(ctx) {
  const { s, shuffle, random } = ctx, n = s.players.length, [rep, op] = cast(ctx, n >= 4 ? 2 : 1).map((p) => p.id);
  const rounds = steps(ctx, [2, 3, 3]), people = shuffle(PEOPLE.map((_, i) => i)).slice(0, PASSERS.length), prank = 1 + Math.floor(random() * (rounds - 1));
  s.stage = {
    kind: 'outside', rep, op: op ?? null, who: [rep, op].filter(Boolean), people, order: shuffle(PASSERS.map((_, i) => i)), questions: shuffle([0, 1, 2]),
    rounds, n: 0, asked: null, turn: null, mic: 'self', wrong: 0, off: 0, tried: [], log: [], reply: false, lady: null, prank: null, prankAt: prank, bus: null, busAt: rounds - prank, busy: 0,
    switchBy: 0, speaker: 'host', hostStays: true,
  };
  Object.assign(s.field, op ? CAM_RACK : FIELD_HOME, { by: null }); // ohne Kameraperson hat sie schon jemand hinausgestellt
  enter(s.stage, 'call', Math.round(CALL * ctx.tune.task));
  ctx.say(op ? `und ${player(s, op).name} müssen raus auf die Straße!` : 'muss raus auf die Straße!', true, 'call', player(s, rep).name);
  ctx.speak('hostStreetCall', Math.floor(random() * 2));
}
const miked = (s) => { const p = player(s, s.stage.rep); return p?.item === 'mic' && isStreet(p.x, p.z); }; // mit dem Mikro draußen
const ready = (s) => { const st = s.stage, op = player(s, st.op); return miked(s) && (!op || (s.field.by === op.id && isStreet(op.x, op.z))); };
function begin(ctx) {
  const { s } = ctx, st = s.stage;
  if (st.op && s.field.by !== st.op) dropOp(s);
  st.switchBy = s.t + SWITCH;
  find(ctx);
}
function dropOp(s) { const st = s.stage, p = player(s, st.op); if (p?.item === 'cam') p.item = null; st.op = null; s.field.by = null; st.who = [st.rep]; Object.assign(s.field, FIELD_HOME); }
// Frau Krawuttke nimmt das Mikro, Punkte gibt es dafür keine
function standIn(ctx) {
  const { s } = ctx, st = s.stage, p = player(s, st.rep);
  if (p?.item === 'mic') p.item = null;
  Object.assign(st, { rep: LADY, who: [st.op].filter(Boolean), lady: { x: WAY_OUT.x + 0.6, z: WAY_OUT.z }, mic: 'self' });
}
function find(ctx) {
  const st = ctx.s.stage;
  Object.assign(st, { asked: null, turn: null, mic: 'self', wrong: 0, off: 0, tried: [], n: st.n + 1, speaker: 'field' });
  enter(st, 'find', Math.round(FIND * ctx.tune.task));
}
export const wanted = (st) => st.order[st.n - 1]; // Platz der Person, die befragt werden soll
function talk(ctx, i) {
  const { s } = ctx, st = s.stage;
  Object.assign(st, { asked: i, turn: 'rep', mic: 'self', wrong: 0, off: 0 });
  enter(st, 'talk', ASK + ANSWER);
  // Wer fragt, tut das mit eigener Stimme: ask in speech/lines.json hat je Frage die vier Stimmen der Crew
  const q = st.questions[st.n - 1];
  if (st.rep === LADY) ctx.speak('askLady', q); else ctx.speak('ask', q * VOICES + (player(s, st.rep)?.voice ?? 0));
  if (st.n - 1 === st.busAt) { st.bus = { from: s.t, until: s.t + BUS }; st.busy = 0; }
  if (st.n - 1 === st.prankAt) st.prank = { x: PASSERS[i].x + (i === PASSERS.length - 1 ? -PRANK.dx : PRANK.dx), z: PRANK.z, left: PRANK_TIME, seen: 0 };
}
export const answerOf = (st) => PEOPLE[st.people[st.asked]].voice * 3 + st.questions[st.n - 1];
function finish(ctx) {
  const { s } = ctx, st = s.stage, all = ASK + ANSWER, badMic = st.wrong > all / 2, badShot = st.off > all / 2, ok = !badMic && !badShot, mine = st.rep !== LADY;
  if (mine) {
    if (badMic) { ctx.score(-4); ctx.say('Das Mikro war fast immer beim Falschen. Zu Hause lesen sie jetzt Lippen.', false, 'street'); }
    else if (badShot) ctx.say('Das Interview war gut zu hören. Zu sehen war ein Stück Bordstein.', false, 'street');
    else { ctx.score(5); for (const id of crew(s)) ctx.credit(id); ctx.say('Ein echtes Interview mit einem echten Menschen. Der Sender ist gerührt.', true, 'street'); }
  }
  st.log = [...st.log, mine && ok];
  st.speaker = 'field';
  // Der Moderator antwortet aus dem Studio, aber nur auf das, was man auch hören konnte
  st.reply = !badMic;
  if (st.reply) ctx.speak('hostStreetReply', answerOf(st));
  enter(st, 'pause', st.reply ? REPLY : PAUSE);
}
function goHome(ctx) {
  const { s } = ctx, st = s.stage;
  if (!st.log.some(Boolean)) ctx.fail('Die Straßenumfrage ergab, dass die Straße leer sein möchte.');
  Object.assign(st, { speaker: 'host', asked: null, turn: null, prank: null, switchBy: s.t + SWITCH });
  enter(st, 'home', SWITCH);
  ctx.speak('hostStreetEnd', Math.floor(ctx.random() * 2));
}
// Die Regie hat drei Sekunden, um auf Kamera 4 oder zurück ins Studio zu schalten
function switched(ctx, there) {
  const { s } = ctx, st = s.stage, right = (s.live === FIELD) === there;
  if (!st.switchBy || (!right && s.t < st.switchBy)) return;
  st.switchBy = 0;
  if (right) return void ctx.score(2);
  ctx.score(-3);
  ctx.say(there ? 'Draußen wartet jemand auf sein Zeichen. Im Studio wartet man mit.' : 'Die Straße ist noch auf Sendung. Es passiert dort nichts.', false, 'street');
}

export function tick(ctx, dt, frozen) {
  const { s } = ctx, st = s.stage;
  if (frozen || st.phase === 'done') return;
  if (st.op && !player(s, st.op)) dropOp(s);
  if (st.rep !== LADY && !player(s, st.rep)) { standIn(ctx); if (st.phase === 'call') begin(ctx); }
  track(s, st.asked === null ? null : PASSERS[st.asked], reporter(s), dt);
  traffic(ctx, dt);
  st.left -= dt;
  if (st.phase === 'call') { if (ready(s)) begin(ctx); return; } // wartet, bis Mikro und Kamera draußen sind
  if (st.phase === 'home') { switched(ctx, false); if (!st.switchBy) st.phase = 'done'; return; }
  switched(ctx, true);
  if (st.phase === 'pause') { if (st.left <= 0) { if (st.n < st.rounds) find(ctx); else goHome(ctx); } return; }
  if (st.phase === 'find') { if (st.rep === LADY) stroll(ctx, dt); return; } // wartet, bis die Regie jemanden auswählt
  // Im Gespräch: erst die Frage, dann die Antwort. Das Mikro gehört zu dem, der redet
  const speaks = ASK + ANSWER - st.left < ASK ? 'rep' : 'passer', at = PASSERS[st.asked], who = reporter(s);
  if (speaks !== st.turn) { st.turn = speaks; if (speaks === 'passer') ctx.speak('street', answerOf(st)); }
  if (st.rep === LADY) st.mic = speaks === 'rep' ? 'self' : 'passer';
  if (!s.ad) { // in der Werbepause zählt das Interview nicht: kein Mikro-Fehler, kein Bild-Fehler, kein Streich
    if ((st.mic === 'self') !== (speaks === 'rep') || distance(who, at) > FAR) st.wrong += dt;
    if (!framed(s)) st.off += dt;
    mischief(ctx, dt);
  }
  if (st.left <= 0) finish(ctx);
}
function stroll(ctx, dt) {
  const st = ctx.s.stage, to = { x: PASSERS[wanted(st)].x - 0.85, z: PASSERS[wanted(st)].z - 0.25 }, d = distance(st.lady, to), step = STROLL * 1.4 * dt / 1000;
  if (d > step) return void (st.lady = { x: st.lady.x + (to.x - st.lady.x) / d * step, z: st.lady.z + (to.z - st.lady.z) / d * step });
  st.lady = to;
  talk(ctx, wanted(st));
}
// Der Bus macht es erst laut und lässt den Pegel danach zu leise zurück
function traffic({ s }, dt) {
  const st = s.stage;
  if (!st.bus) return;
  const louder = s.t < st.bus.until, goal = louder ? 1 : 0, step = Math.min(Math.abs(goal - st.busy), dt / SLOPE);
  st.busy += louder ? step : -step;
  s.level = Math.max(-1, Math.min(1, s.level + (louder ? step : -step) * ROAR));
  if (!louder && st.busy <= 0) st.bus = null;
}
function mischief(ctx, dt) {
  const { s } = ctx, st = s.stage, k = st.prank;
  if (!k) return;
  if (s.live === FIELD && inFrame(s, k)) k.seen += dt;
  if (k.seen >= SEEN) { st.prank = null; ctx.score(-3); ctx.say('Ein Fremder winkt groß ins Bild. Er grüßt seine Mutter.', false, 'street'); }
  else if ((k.left -= dt) <= 0) st.prank = null;
}

export function act(ctx, p, name, i, value) {
  const { s } = ctx, st = s.stage, rep = st.rep === p.id, op = st.op === p.id;
  if (name === 'mic') {
    if (rep && st.phase === 'call' && distance(p, CASE) <= TAKE) p.item = 'mic';
    return true;
  }
  if (name === 'shoulder') {
    if (op && st.phase === 'call' && distance(p, CAM_RACK) <= TAKE) { p.item = 'cam'; s.field.by = p.id; }
    return true;
  }
  if (name === 'zoom') { if (s.field.by === p.id && Number.isFinite(value)) zoomField(s, value); return true; }
  if (name === 'ask') {
    if (!rep || st.phase !== 'find' || !PASSERS[i] || distance(p, PASSERS[i]) > NEAR || st.tried.includes(i)) return true;
    if (i === wanted(st)) { talk(ctx, i); return true; }
    st.tried = [...st.tried, i];
    ctx.slip(); ctx.score(-3);
    ctx.say('fragt den Falschen. Der wartet nur auf den Bus.', false, 'silly', p.name);
    return true;
  }
  if (name === 'turn') { if (rep && st.phase === 'talk') st.mic = st.mic === 'self' ? 'passer' : 'self'; return true; }
  if (name === 'shoo') {
    if (!st.prank || distance(p, st.prank) > SHOO) return true;
    st.prank = null;
    ctx.score(2); ctx.credit(p.id);
    ctx.say('schickt den Störenfried weg. Seine Mutter wird ihn später grüßen.', true, 'silly', p.name);
    return true;
  }
  return false;
}
// Rettung: Der Reporter steht nicht mit dem Mikro draußen, oder die Befragung fällt aus. Beides kostet 4
export function rescue(ctx) {
  const { s } = ctx, st = s.stage;
  if (st.phase === 'call') {
    ctx.score(-4 * ctx.tune.bad);
    ctx.say('steht nicht mit dem Mikro auf der Straße. Frau Krawuttke geht selbst hinaus.', false, 'call', player(s, st.rep)?.name);
    standIn(ctx);
    begin(ctx); // ohne Kameramann geht die Kamera mit, sonst fällt er weg
    return { who: 'lady', x: CASE.x, z: CASE.z, text: 'Geben Sie her!' };
  }
  const at = PASSERS[wanted(st)];
  ctx.score(-4 * ctx.tune.bad);
  ctx.say('Niemand wurde befragt. Man hört nur den Wind und einen Hund.', false, 'street');
  Object.assign(st, { log: [...st.log, false], reply: false });
  enter(st, 'pause', PAUSE);
  return { who: 'lady', x: at.x, z: at.z, text: 'Geben Sie her!' };
}
// Nur aufräumen, ohne Punkte
export function end(ctx) {
  const { s } = ctx;
  if (s.live === FIELD) s.live = 1;
  s.players.forEach((p) => { if (GEAR.includes(p.item)) p.item = null; });
  Object.assign(s.field, CAM_RACK, { by: null });
}

// Offen, solange die Crew nicht draußen steht (call) oder niemand befragt ist (find)
export function task(s) {
  const st = st0(s);
  if (st?.phase === 'call') return { left: st.left, total: st.total, name: 'die Außenreporter', helper: 'Frau Krawuttke' };
  if (st?.phase === 'find') return { left: st.left, total: st.total, name: `Interview ${st.n}`, helper: 'Frau Krawuttke' };
  return null;
}

// ---------- Texte für die Anzeige ----------
export const canTurn = (v, id) => st0(v)?.rep === id && v.stage.phase === 'talk';
// Was gerade in den Sprechblasen steht
export function bubbles(v) {
  const st = st0(v);
  if (!st) return { rep: '', passer: '' };
  if (st.phase === 'find' && st.tried.length) return { rep: '', passer: GRUMBLE, at: st.tried.at(-1) };
  if (st.phase !== 'talk') return { rep: '', passer: '' };
  const a = answerOf(st);
  return st.turn === 'passer' ? { rep: '', passer: ANSWERS[Math.floor(a / 3)][a % 3], at: st.asked } : { rep: QUESTIONS[a % 3], passer: '' };
}
// Die Tafel in der Regie: wer gesucht wird und was er gefragt wird
export const board = (st) => {
  if (st?.kind !== 'outside') return null;
  if (st.phase === 'call') return { title: 'Gleich: Außenreporter', lines: [] };
  if (!['find', 'talk', 'pause'].includes(st.phase)) return null;
  return { title: `Interview ${st.n} von ${st.rounds}`, lines: [`Gesucht: ${PEOPLE[st.people[wanted(st)]].text}`, `Frage: ${QUESTIONS[st.questions[st.n - 1]]}`] };
};
export function card(v, id, here) {
  const st = st0(v);
  if (!st || st.phase === 'done') return null;
  const rep = st.rep === id, op = st.op === id, bar = Math.max(0, st.left / st.total), name = (x) => v.players.find((p) => p.id === x)?.name;
  const item = v.players.find((p) => p.id === id)?.item;
  if (st.phase === 'call') {
    if (rep) return { key: 'outCall', kind: 'freeze', bar, text: item !== 'mic' ? 'Du bist der Außenreporter! Hol zuerst das Mikro aus der Tonkabine (E)!' : here === 'street' ? 'Du bist mit dem Mikro draußen. Gleich geht es los, frag die Regie, wen du befragen sollst!' : 'Jetzt raus mit dem Mikro! Durch die braune Tür und den Flur entlang bis auf die Straße!' };
    if (op) return { key: 'outCall', kind: 'freeze', bar, text: item !== 'cam' ? 'Du führst die Außenkamera! Hol Kamera 4 vom Wagen in der Regie (E)!' : here === 'street' ? 'Du trägst Kamera 4. Sie folgt deinem Blick, mit dem Mausrad zoomst du.' : 'Jetzt raus mit Kamera 4! Durch die braune Tür und den Flur entlang bis auf die Straße!' };
    return { key: 'outCall', bar, text: here === 'control' ? 'Gleich kommt die Straße. Wenn draußen alle bereit sind, schalte auf Kamera 4!' : `${[name(st.rep), name(st.op)].filter(Boolean).join(' und ')} ${st.op ? 'gehen' : 'geht'} vor die Tür. Übernehmt so lange die Arbeit!` };
  }
  if (st.phase === 'home') return here === 'control' ? { key: 'outHome', kind: 'freeze', bar, text: 'Das war die Straße. Zurück auf eine Studiokamera!' } : rep || op ? { key: 'outHome', text: 'Geschafft! Komm wieder herein.' } : null;
  if (here === 'control') {
    if (v.live !== FIELD) return { key: 'outCut', kind: 'freeze', text: 'Die Straße wartet! Schalte auf Kamera 4!' };
    const text = PEOPLE[st.people[wanted(st)]].text, tafel = st.phase === 'find' ? ' Es steht auch auf der Tafel.' : '';
    return { key: `out${st.n}${st.phase}`, bar: st.phase === 'pause' ? undefined : bar, text: st.phase === 'pause' ? (st.reply ? 'Der Moderator antwortet. Bleib auf Kamera 4, gleich kommt der Nächste.' : 'Gleich kommt der Nächste.') : st.phase === 'talk' ? 'Das Interview läuft. Sag Bescheid, wenn man die beiden nicht gut sieht!' : st.rep === LADY ? `Frau Krawuttke sucht sich selbst jemanden.${tafel}` : `Sag ${name(st.rep)}, wer dran ist: ${text}!${tafel}` };
  }
  if (here === 'booth') return st.bus ? { key: `bus${v.t < st.bus.until}`, kind: 'freeze', text: v.t < st.bus.until ? 'Draußen fährt ein Bus vorbei! Pegel runter!' : 'Der Bus ist weg. Pegel wieder hoch!' } : { key: 'outBooth', text: 'Die Straße ist laut. Wenn ein Bus kommt, muss der Pegel runter und danach wieder hoch.' };
  if (rep) {
    if (st.phase === 'pause') return { key: `out${st.n}p`, text: st.reply ? 'Der Moderator antwortet aus dem Studio. Gleich kommt der Nächste.' : 'Durchatmen. Gleich kommt der Nächste.' };
    if (st.phase === 'find') return { key: `out${st.n}f`, bar, text: 'Wen sollst du befragen? Nur die Regie weiß es. Geh hin und drück E!' };
    const right = (st.mic === 'self') === (st.turn === 'rep');
    return { key: `out${st.n}t`, bar, kind: right ? '' : 'freeze', text: right ? (st.mic === 'self' ? 'Du redest, das Mikro ist bei dir. Gleich kommt die Antwort!' : `Gut so, das Mikro ist drüben. „${bubbles(v).passer}“`) : st.turn === 'rep' ? 'Du redest! Mikro zu dir (E)!' : 'Jetzt antwortet dein Gegenüber! Mikro hinüber (E)!' };
  }
  if (op) return st.prank ? { key: 'outPrank', kind: 'freeze', text: 'Da winkt einer ins Bild! Dreh weg, oder jemand schickt ihn fort (E)!' } : { key: 'outOp', text: framed(v) ? 'Schönes Bild. Bleib dran!' : 'Beide müssen ins Bild, und groß genug! Mausrad zoomt.' };
  return here === 'street' ? { key: 'outRest', text: st.prank ? 'Da winkt einer ins Bild! Schick ihn fort (E)!' : 'Hier wird gedreht. Bleib aus dem Bild!' } : null;
}
