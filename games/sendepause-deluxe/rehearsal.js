// Probe im Vorlauf: ein Schritt einer neuen Rubrik mit den echten Regeln, ohne Uhr, Quote und Pannen. Reine Regeln, läuft nur beim Host.
import { CROWD_SEATED } from './layout.js';
import { ACT_NAMES } from './guest.js';
import { RUBRICS } from './rundown.js';
import { stageOf } from './stages.js';

export const INTRO = 8000, DARK = 1500, PRAISE = 4500; // so lange dauern die Sätze des Moderators: hostProbe und hostProbeDone in speech/lines.json
const OOPS = 4000, HINT = 5000; // hostProbeOops, hostProbeHint
export const HINT_AFTER = 20_000; // so lange darf etwas hängen, bis er nachhilft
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
  change: 'Umbau. Die alte Kulisse ins Lager, die neue auf die Bühne. Erst den Vorhang aufziehen, zu zweit geht es schneller.',
};
const keyOf = (q) => (q.id === 'guest' ? `act:${q.act}` : q.id);
export const titleOf = (q) => (q.id === 'basics' ? 'Grundlagen' : q.id === 'guest' ? ACT_NAMES[q.act] : RUBRICS[q.id].name);

// Ein Schritt ist geschafft, und zwar von der Crew
function solved(s, probe) {
  const st = s.stage;
  if (probe.id === 'basics') return ['cut', 'level', 'mood'].every((k) => probe.done[k]);
  if (probe.id === 'change') return s.sets.some((k) => (k.id === s.change.old && k.at === 'depot') || (k.id === s.change.next && k.at === 'stage'));
  if (!st) return false;
  if (st.kind === 'cooking') return st.log.some((ok, i) => ok && !(st.chef && st.recipe[i].startsWith('stir')));
  if (st.kind === 'shopping' || st.kind === 'weather') return st.n >= 1 && ['pause', 'done'].includes(st.phase);
  if (st.kind === 'contest') return st.phase === 'pause' && st.result !== null;
  if (st.kind === 'outside') return st.log.some(Boolean);
  if (st.act === 'tower') return (st.tower?.length ?? 0) >= 1;
  if (st.act === 'juggle') return (st.air?.length ?? 0) >= 2;
  return st.phase === 'show' && st.step === 'pause';
}
const STAGELESS = ['basics', 'change']; // sie brauchen keine Rubrik auf der Bühne
const lost = (s, q) => !STAGELESS.includes(q.id) && (!s.stage || ['done', 'sub', 'back'].includes(s.stage.phase)); // vorbei, ohne dass es geklappt hat

// Woran die Crew gerade hängt: Nummer des Rufs in hostProbeHint, sonst null
const ACT_HINTS = { quiz: 13, magic: 14, tower: 15, juggle: 16 };
function stuck(s, probe) {
  const st = s.stage;
  if (probe.id === 'basics') { const i = ['cut', 'level', 'mood'].findIndex((k) => !probe.done[k]); return i < 0 ? null : i; }
  if (probe.id === 'change') return s.curtain.open ? 18 : 17;
  if (!st) return null;
  if (st.kind === 'contest') return { call: 8, ask: 9 }[st.phase] ?? null;
  if (st.kind === 'outside') return { call: 10, find: 11 }[st.phase] ?? null;
  if (st.kind === 'guest') return st.phase === 'call' ? 12 : st.phase === 'show' && (st.step ?? 'ask') === 'ask' && !st.hidden ? ACT_HINTS[st.act] : null;
  if (st.phase === 'call') return 3;
  if (st.kind === 'cooking') return st.phase === 'step' && !st.alone ? 4 : null;
  if (st.kind === 'shopping') return st.phase === 'offer' ? (st.delivered ? 6 : 5) : null;
  return st.phase === 'ask' ? 7 : null;
}
// Hängt es ewig an derselben Stelle, ruft er dazwischen. Jeder Fortschritt stellt die Uhr zurück
function nudge(ctx, probe, dt) {
  const { s } = ctx, st = s.stage, i = stuck(s, probe);
  const at = [i, st?.n, st?.log?.length, st?.tower?.length, st?.air?.length, s.sets.map((k) => k.holders.length).join('')].join();
  if (probe.stuck?.at !== at) probe.stuck = { at, ms: 0 };
  if (i === null || (probe.stuck.ms += dt) < HINT_AFTER || probe.quiet > s.t) return;
  probe.stuck.ms = 0;
  say(ctx, probe, 'hostProbeHint', i, HINT);
}
function next(ctx) {
  const { s } = ctx;
  let q = s.pre.queue.shift();
  while (q?.id === 'guest' && s.players.length < 3) q = s.pre.queue.shift(); // ohne drei Leute gibt es keine Bühne für den Gast
  s.pre.probe = q ? { ...q, step: 'intro', left: INTRO, votes: [], done: {} } : null;
  if (!q) return;
  open(ctx, s.pre.probe);
  say(ctx, s.pre.probe, 'hostProbe', Object.keys(EXPLAIN).indexOf(keyOf(q)), INTRO); // nach open: Die Rubrik sagt sonst zuerst ihren eigenen Satz
}
// quiet: Bis dahin redet er, und nichts fällt ihm ins Wort
function say(ctx, probe, pool, i, ms) {
  probe.quiet = 0;
  ctx.speak(pool, i);
  probe.quiet = ctx.s.t + ms;
}
// Die Crew macht etwas falsch: Er kommentiert es, wenn er nicht gerade redet
export function mistake(ctx) {
  const { s } = ctx, probe = s.pre.probe;
  if (probe.step === 'dark' || probe.quiet > s.t) return;
  say(ctx, probe, 'hostProbeOops', (s.pre.oops = (s.pre.oops ?? -1) + 1), OOPS);
}
function open(ctx, probe) {
  const { s } = ctx;
  if (probe.id === 'basics') Object.assign(s, { live: 0, facing: 1, level: 0.75, mood: 0.1 });
  else if (probe.id === 'change') ctx.openChange();
  else ctx.openStage(probe.id, probe.act);
}
export function tick(ctx, dt) {
  const { s } = ctx, p = s.pre;
  if (p.at < CROWD_SEATED || (!p.probe && (!p.queue.length || p.at < p.talk))) return false; // die erste Probe wartet, bis er ausgeredet hat
  if (!p.probe) { p.talk = 0; p.ready = []; next(ctx); return true; }
  const probe = p.probe;
  s.t += dt;
  p.talk = probe.quiet > s.t ? p.at + 1 : 0; // sein Mund bewegt sich, solange er redet (world.js)
  if (probe.step === 'dark') { if ((probe.left -= dt) <= 0) next(ctx); return true; }
  if (s.players.length && s.players.every((q) => probe.votes.includes(q.id))) { leave(ctx); return true; } // wer noch da ist, hat abgestimmt: auch wenn die Abstimmung vor einem Abgang war
  if (probe.step === 'intro' && (probe.left -= dt) <= 0) probe.step = 'try';
  if (probe.id === 'basics') {
    if (probe.step === 'try') {
      if (s.live === s.facing) probe.done.cut = true;
      if (Math.abs(s.level) <= 0.4) probe.done.level = true;
      if (s.mood >= 0.9) probe.done.mood = true;
    }
  } else if (probe.id === 'change') {
    ctx.changing(dt);
    s.change.left = s.change.total; // ohne Uhr
  } else {
    stageOf(s)?.tick(ctx, dt, false);
    ctx.hostWalks(dt);
    if (s.stage && stageOf(s)?.task?.(s)) s.stage.left = s.stage.total; // ohne Uhr: Wer auf die Crew wartet, wartet ewig
    if (lost(s, probe) && !solved(s, probe)) {
      if (probe.id === 'guest' && s.players.length < 3) { leave(ctx); return true; } // ohne Bühne geht der Gast nicht wieder auf
      const { line } = s; // der Kommentar zum Fehler überlebt den Neuaufbau
      ctx.closeStage(); open(ctx, probe);
      s.line = line;
    }
  }
  if (probe.step === 'try' && solved(s, probe)) leave(ctx, true);
  else if (probe.step === 'try') nudge(ctx, probe, dt);
  return true;
}
function leave(ctx, praise) {
  const { s } = ctx, probe = s.pre.probe;
  Object.assign(probe, { step: 'dark', left: praise ? PRAISE : DARK }); // vor dem Abbau: Was dabei schiefgeht, kommentiert er nicht
  if (probe.id !== 'basics') ctx.closeStage(); // räumt auch den Umbau wieder ab
  if (praise) say(ctx, probe, 'hostProbeDone', (s.pre.praised = (s.pre.praised ?? -1) + 1), PRAISE);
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
