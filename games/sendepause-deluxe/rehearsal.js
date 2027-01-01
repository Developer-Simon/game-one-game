// Probe im Vorlauf: ein Schritt einer neuen Rubrik mit den echten Regeln, ohne Uhr, Quote und Pannen. Reine Regeln, läuft nur beim Host.
import { CROWD_SEATED } from './layout.js';
import { ACT_NAMES } from './guest.js';
import { RUBRICS } from './rundown.js';
import { stageOf } from './stages.js';

export const INTRO = 6000, DARK = 1500;
export const EXPLAIN = {
  basics: 'Erst die Grundlagen: Die Regie schaltet auf die Kamera, in die ich schaue. Der Ton bringt den Pegel ins Grüne. Und jemand zieht am roten Hebel.',
  cooking: 'Wir kochen. Die Regie kennt das Rezept, das Studio bringt die Zutaten, der Koch fragt nach.',
  shopping: 'Wir verkaufen etwas. Die Regie weiß was, der Preis steht am Produkt.',
  weather: 'Das Wetter macht ihr selbst. Die Regie weiß, was an dem Ort los ist.',
  quiz: 'Quiz. Zwei stehen am Pult, der Rest sagt heimlich vor. Das richtige Zeichen kennt nur die Regie.',
  outside: 'Wir gehen auf die Straße. Mikro und Kamera raus, und die Regie sagt, wen ihr fragt.',
  'act:quiz': 'Kreuzverhör. Der Gast wird gefragt, die Regie kennt die Antwort, das Studio hält das Schild.',
  'act:magic': 'Zaubertrick. Der Gast lenkt ab, ihr schmuggelt geduckt.',
  'act:tower': 'Der Gast baut einen Turm. Die Regie kennt die Reihenfolge, ihr bringt die Stücke.',
  'act:juggle': 'Der Gast jongliert. Ihr werft zu, was das Publikum sehen will.',
};
const keyOf = (q) => (q.id === 'guest' ? `act:${q.act}` : q.id);
export const titleOf = (q) => (q.id === 'basics' ? 'Grundlagen' : q.id === 'guest' ? ACT_NAMES[q.act] : RUBRICS[q.id].name);

// Ein Schritt ist geschafft, und zwar von der Crew
function solved(s, probe) {
  const st = s.stage;
  if (probe.id === 'basics') return ['cut', 'level', 'mood'].every((k) => probe.done[k]);
  if (!st) return false;
  if (st.kind === 'cooking') return st.log.some((ok, i) => ok && !(st.chef && st.recipe[i].startsWith('stir')));
  if (st.kind === 'shopping' || st.kind === 'weather') return st.n >= 1 && ['pause', 'done'].includes(st.phase);
  if (st.kind === 'contest') return st.phase === 'pause' && st.result !== null;
  if (st.kind === 'outside') return st.log.some(Boolean);
  if (st.act === 'tower') return (st.tower?.length ?? 0) >= 1;
  if (st.act === 'juggle') return (st.air?.length ?? 0) >= 2;
  return st.phase === 'show' && st.step === 'pause';
}
const lost = (s, q) => q.id !== 'basics' && (!s.stage || ['done', 'sub', 'back'].includes(s.stage.phase)); // vorbei, ohne dass es geklappt hat

function next(ctx) {
  const { s } = ctx;
  let q = s.pre.queue.shift();
  while (q?.id === 'guest' && s.players.length < 3) q = s.pre.queue.shift(); // ohne drei Leute gibt es keine Bühne für den Gast
  s.pre.probe = q ? { ...q, step: 'intro', left: INTRO, votes: [], done: {} } : null;
  if (q) open(ctx, s.pre.probe);
}
function open(ctx, probe) {
  const { s } = ctx;
  if (probe.id === 'basics') Object.assign(s, { live: 0, facing: 1, level: 0.75, mood: 0.1 });
  else ctx.openStage(probe.id, probe.act);
}
export function tick(ctx, dt) {
  const { s } = ctx, p = s.pre;
  if (p.at < CROWD_SEATED || (!p.probe && !p.queue.length)) return false;
  if (!p.probe) { p.talk = 0; p.ready = []; next(ctx); return true; }
  const probe = p.probe;
  s.t += dt;
  if (probe.step === 'dark') { if ((probe.left -= dt) <= 0) next(ctx); return true; }
  if (s.players.length && s.players.every((q) => probe.votes.includes(q.id))) { leave(ctx); return true; } // wer noch da ist, hat abgestimmt: auch wenn die Abstimmung vor einem Abgang war
  if (probe.step === 'intro' && (probe.left -= dt) <= 0) probe.step = 'try';
  if (probe.id === 'basics') {
    if (probe.step === 'try') {
      if (s.live === s.facing) probe.done.cut = true;
      if (Math.abs(s.level) <= 0.4) probe.done.level = true;
      if (s.mood >= 0.9) probe.done.mood = true;
    }
  } else {
    stageOf(s)?.tick(ctx, dt, false);
    ctx.hostWalks(dt);
    if (s.stage && stageOf(s)?.task?.(s)) s.stage.left = s.stage.total; // ohne Uhr: Wer auf die Crew wartet, wartet ewig
    if (lost(s, probe) && !solved(s, probe)) {
      if (probe.id === 'guest' && s.players.length < 3) { leave(ctx); return true; } // ohne Bühne geht der Gast nicht wieder auf
      ctx.closeStage(); open(ctx, probe);
    }
  }
  if (probe.step === 'try' && solved(s, probe)) leave(ctx);
  return true;
}
function leave(ctx) {
  const { s } = ctx, probe = s.pre.probe;
  if (probe.id !== 'basics') ctx.closeStage();
  Object.assign(probe, { step: 'dark', left: DARK });
}
// Daumen hoch: Zeigen ihn alle, ist die Probe übersprungen
export function vote(ctx, p) {
  const { s } = ctx, probe = s.pre.probe;
  if (!probe || probe.step === 'dark') return;
  probe.votes = probe.votes.includes(p.id) ? probe.votes.filter((x) => x !== p.id) : [...probe.votes, p.id];
  if (s.players.every((q) => probe.votes.includes(q.id))) leave(ctx);
}
export function cards(v) {
  const probe = v.pre?.probe;
  if (!probe) return [];
  if (probe.step === 'dark') return [{ key: 'probeDark', text: 'Umbau für die nächste Probe.' }];
  const n = v.players.filter((p) => probe.votes.includes(p.id)).length;
  return [
    { key: `probe${keyOf(probe)}`, kind: 'freeze', text: `Probe: ${titleOf(probe)}. ${EXPLAIN[keyOf(probe)]}` },
    { key: 'probeSkip', text: `Ohne Uhr, Fehler kosten nichts. Kennt ihr das? Alle Daumen hoch (Taste 2) überspringt: ${n} von ${v.players.length}.` },
  ];
}
