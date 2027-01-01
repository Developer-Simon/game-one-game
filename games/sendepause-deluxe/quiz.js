// Kreuzverhör: Der Gast kennt die Frage, die Regie den Steckbrief, das Studio hat die Schilder. Reine Regeln.
import { distance, GUEST, roomOf } from './layout.js';
import { steps } from './mishaps.js';

export const TOPICS = ['Haustier', 'Vorstrafe', 'Angst vor', 'Leibspeise', 'Hobby', 'Geheimnis'];
// Je Thema drei Fragen, dieselbe Reihenfolge wie hostQuiz in speech/lines.json
export const QUESTIONS = [
  ['Haben Sie eigentlich Haustiere?', 'Wer wartet zu Hause auf Sie?', 'Wen füttern Sie jeden Morgen?'],
  ['Weswegen waren Sie vor Gericht?', 'Was steht in Ihrem Führungszeugnis?', 'Wofür haben Sie damals gesessen?'],
  ['Wovor haben Sie am meisten Angst?', 'Was lässt Sie nachts nicht schlafen?', 'Wovor laufen Sie schreiend weg?'],
  ['Was essen Sie am liebsten?', 'Was kommt bei Ihnen sonntags auf den Tisch?', 'Wofür würden Sie nachts aufstehen und kochen?'],
  ['Was machen Sie in Ihrer Freizeit?', 'Womit verbringen Sie Ihre Wochenenden?', 'Was können Sie besser als alle anderen?'],
  ['Was weiß Ihre Mutter bis heute nicht?', 'Was wollten Sie noch nie im Fernsehen sagen?', 'Was verschweigen Sie uns?'],
];
export const ROLES = [
  { name: 'Dr. Quark, Löffelforschung', facts: ['Molch Gerd', 'Suppenschmuggel', 'Schubladen', 'Kalter Grießbrei', 'Besteck sortieren', 'Isst mit den Fingern'] },
  { name: 'Baronin von Toast', facts: ['Elf Wellensittiche', 'Kutsche falsch geparkt', 'Krümel', 'Weißbrot ohne alles', 'Seufzen', 'Der Titel ist gekauft'] },
  { name: 'Kapitän Pfütze', facts: ['Ein nasser Hund', 'Tretboot entführt', 'Tiefes Wasser', 'Fischstäbchen', 'Knoten vergessen', 'Wird im Bus seekrank'] },
  { name: 'Madame Orakula, Hellseherin', facts: ['Eine blinde Katze', 'Lottobetrug', 'Überraschungen', 'Glückskekse', 'Minigolf', 'Sieht ohne Brille nichts'] },
  { name: 'Rüdiger, Weltmeister im Warten', facts: ['Eine Schildkröte', 'Zu früh gekommen', 'Rolltreppen', 'Eintopf vom Vortag', 'Schlange stehen', 'Hat es immer eilig'] },
  { name: 'Prof. Knall, Erfinder', facts: ['Ein Staubsauger', 'Garage gesprengt', 'Bedienungsanleitungen', 'Toast, sehr dunkel', 'Dübeln', 'Alles nur abgeschaut'] },
];
const PAUSE = 1500, READ = 9;
const isSign = (item) => typeof item === 'string' && item.startsWith('sign:');
const drop = (s) => s.players.forEach((p) => { if (isSign(p.item)) p.item = null; });

function ask(ctx) {
  const { s, pick, shuffle, random } = ctx, st = s.stage, topic = st.order[st.n], { facts } = ROLES[st.role], i = Math.floor(random() * 3);
  const right = facts[topic], trap = facts[pick([0, 1, 2, 3, 4, 5].filter((t) => t !== topic))], other = pick(ROLES.filter((_, r) => r !== st.role)).facts[topic];
  drop(s);
  Object.assign(st, { n: st.n + 1, step: 'ask', left: st.time, total: st.time, topic, question: QUESTIONS[topic][i], right, signs: shuffle([right, trap, other]), speaker: 'host' });
  ctx.speak('hostQuiz', topic * 3 + i);
}
const rest = ({ s }) => { drop(s); Object.assign(s.stage, { step: 'pause', left: PAUSE, total: PAUSE, speaker: 'host' }); };

export function start(ctx) {
  const { s, shuffle, random } = ctx, fewer = s.players.length <= 3, count = steps(ctx, [2, 3, 4], fewer);
  Object.assign(s.stage, { count, n: 0, time: Math.round((fewer ? 21_000 : 15_000) * ctx.tune.task), role: Math.floor(random() * ROLES.length), order: shuffle([0, 1, 2, 3, 4, 5]) });
  ask(ctx);
}
export function tick(ctx, dt) {
  const { s } = ctx, st = s.stage;
  st.left -= dt;
  if (st.step === 'ask') st.speaker = st.total - st.left > 4000 ? 'guest' : 'host'; // erst die Frage, dann das Gestammel
  if (st.step === 'pause' && st.left <= 0) { if (st.n < st.count) ask(ctx); else st.over = true; }
}
// Offen, solange der Gast auf seine Frage keine Antwort hat (die Pause zwischen den Fragen läuft von allein)
export const task = ({ stage: st }) => (st.step === 'ask' ? { left: st.left, total: st.total, name: 'die Antwort des Gasts', helper: 'Frau Krawuttke' } : null);
// Rettung: Der Gast antwortet nicht, die Pause beginnt
export function rescue(ctx) {
  ctx.score(-9 * ctx.tune.bad);
  ctx.fail('Der Studiogast wusste nichts über sich selbst.');
  ctx.say('Der Gast stammelt nur. Sehr sympathisch, aber keine Antwort.', false, 'show');
  rest(ctx);
  return { who: 'lady', x: GUEST.x, z: GUEST.z, text: 'Das weiß doch jeder!' };
}
export function act(ctx, p, name, i, value) {
  const { s, score, say } = ctx, st = s.stage;
  if (st.step !== 'ask') return ['sign', 'read'].includes(name);
  if (name === 'sign') {
    const item = `sign:${st.signs[i]}`;
    if (p.id !== st.who && st.signs[i] && p.item !== 'extinguisher' && !s.players.some((q) => q.item === item)) p.item = item;
    return true;
  }
  if (name === 'read') {
    const holder = s.players.find((q) => q.id === value);
    if (p.id !== st.who || !isSign(holder?.item) || roomOf(holder.x, holder.z) !== 'studio' || distance(holder, p) > READ) return true;
    if (holder.item === `sign:${st.right}`) {
      score(7);
      ctx.credit(p.id); ctx.credit(holder.id);
      say(`„${st.right}“. Genau so steht es im Steckbrief!`, true, 'show');
      rest(ctx);
    } else { ctx.slip(); score(-3); holder.item = null; say('liest das falsche Schild vor. Der Moderator nickt trotzdem.', false, 'silly', p.name); }
    return true;
  }
  return false;
}
export function end() {}

export function card(v, id, here) {
  const st = v.stage, mine = v.players.find((p) => p.id === id);
  if (st.step !== 'ask') return null;
  if (id === st.who) return `„${st.question}“ Frag die Regie nach der Antwort! Halt nach dem Schild Ausschau und lies es vor (E).`;
  if (isSign(mine?.item)) return 'Halt das Schild so, dass der Gast es sieht. Aber lauf nicht ins Bild!';
  if (here === 'control') return 'Rechts an der Wand hängt der Steckbrief des Gasts. Frag ihn, was er wissen will, und sag dem Studio das passende Schild!';
  return here === 'studio' ? 'Der Gast braucht ein Schild. Sie hängen links neben der Tür zum Ton. Welches, weiß die Regie.' : null;
}
export const board = (st) => ({ title: ROLES[st.role].name, lines: TOPICS.map((t, i) => `${t}: ${ROLES[st.role].facts[i]}`) });
