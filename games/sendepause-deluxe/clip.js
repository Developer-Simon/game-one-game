// Einspieler: Die Regie startet den Film und muss pünktlich zurückschalten. Reine Regeln, die Bilder macht cinema.js.
import { HOST } from './layout.js';
export const RUN = 12_000;
const EARLY = 1500, LATE = 2000, BLACK = 5000;
// at: Sekunde, in der der Satz beginnt. Dieselben Sätze stehen als clip1 bis clip3 in speech/lines.json
export const CLIPS = [
  { title: 'Miau Royal', lines: [{ at: 0.4, text: 'Miau Royal. Das Katzenfutter für Genießer.' }, { at: 4.4, text: 'Unser Senderchef isst es täglich. Freiwillig.' }, { at: 8.6, text: 'Miau Royal. Auch ohne Katze.' }] },
  { title: 'Fit mit Ziege', lines: [{ at: 0.4, text: 'Fit mit Ziege! Heute: Springen ohne Grund.' }, { at: 4.4, text: 'Und jetzt alle rückwärts!' }, { at: 8.6, text: 'Wer jetzt liegt, macht alles richtig.' }] },
  { title: 'Ihr Sender sucht Personal', lines: [{ at: 0.4, text: 'Ihr Sender sucht Personal. Dringend.' }, { at: 4.4, text: 'Wir bieten ein warmes Arbeitsumfeld.' }, { at: 8.6, text: 'Bewerben Sie sich jetzt. Bitte. Schnell.' }] },
];
export const offAir = (stage) => stage?.kind === 'clip' && ['run', 'over', 'black'].includes(stage.phase);
const enter = (s, phase, left = 0) => Object.assign(s.stage, { phase, left, total: left });

export function start(ctx, seg) { ctx.s.stage = { kind: 'clip', clip: seg.clip ?? 0 }; enter(ctx.s, 'wait', Math.round(5000 * ctx.tune.task)); }
export function tick({ s, say, fail }, dt) {
  const st = s.stage;
  if (st.phase === 'back') return;
  st.left -= dt;
  if (st.phase === 'wait' || st.phase === 'black') return; // läuft erst, wenn jemand den Film startet, und das Schwarzbild bleibt offen
  if (st.left > 0) return;
  if (st.phase === 'run') return void enter(s, 'over', LATE);
  Object.assign(st, { phase: 'black', left: -BLACK, total: BLACK }); // schon fünf Sekunden überzogen, Kosten nur über die Überziehung
  fail('Der stärkste Beitrag des Abends war ein schwarzes Bild.');
  say('Schwarzbild! Die Zuschauer klopfen an ihre Fernseher.', false, 'clip');
}
// Offen, solange der Film nicht läuft oder das Schwarzbild steht
export function task({ stage: st }) {
  if (st.phase === 'wait') return { left: st.left, total: st.total, name: 'der Film', helper: 'der Moderator' };
  if (st.phase === 'black') return { left: st.left, total: st.total, name: 'das Schwarzbild', helper: 'der Moderator' };
  return null;
}
// Rettung: Der Film läuft von allein, oder das Schwarzbild endet. Das Schwarzbild hat seine Strafe schon bekommen
export function rescue(ctx) {
  const { s } = ctx, st = s.stage;
  if (st.phase === 'wait') {
    ctx.score(-5 * ctx.tune.bad);
    ctx.say('Der Film startet von allein. Er hatte wohl Mitleid.', false, 'clip');
    enter(s, 'run', RUN);
  } else enter(s, 'back');
  return { who: 'host', x: HOST.x, z: HOST.z, text: 'Verzeihung.' };
}
export function act({ s, score, say, credit, slip }, p, name) {
  if (name !== 'film') return false;
  const st = s.stage;
  if (st.phase === 'wait') { enter(s, 'run', RUN); return true; }
  if (st.phase === 'back') return true;
  if (st.phase === 'over' || (st.phase === 'run' && st.left <= EARLY)) { score(7); credit(p.id); say('Punktgenau zurück im Studio. Das merkt sich keiner, aber es war schön.', true, 'clip'); }
  else if (st.phase === 'run') { slip(); score(-3); say('schneidet die Pointe ab. Sie war ohnehin schwach.', false, 'silly', p.name); }
  enter(s, 'back');
  return true;
}
export function end() {}
