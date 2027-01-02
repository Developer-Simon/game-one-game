// Probe im Vorlauf: ein Schritt einer neuen Rubrik mit den echten Regeln, ohne Uhr, Quote und Pannen. Reine Regeln, läuft nur beim Host.
import { CHEF_PATH, CROWD_SEATED, deskPath, guestAt } from './layout.js';
import { firstSet, onStage } from './change.js';
import * as interns from './interns.js';
import { ACT_NAMES } from './guest.js';
import { RUBRICS } from './rundown.js';
import { stageOf } from './stages.js';

export const INTRO = 8000, DARK = 1500, PRAISE = 4500; // so lange dauern die Sätze des Moderators: hostProbe und hostProbeDone in speech/lines.json
const BRIDGE = 4000, HURRY = 8000; // hostProbeMove, und ab wann sich im Umbau alle beeilen
const OOPS = 4000, HINT = 5000; // hostProbeOops, hostProbeHint
export const HINT_AFTER = 20_000; // so lange darf etwas hängen, bis er nachhilft
export const EXPLAIN = {
  basics: 'Erst die Grundlagen: Die Regie schaltet auf die Kamera, in die ich schaue. Der Ton bringt den Pegel ins Grüne. Und jemand zieht am roten Hebel.',
  cooking: 'Wir kochen. Die Regie kennt das Rezept, das Studio bringt die Zutaten, der Koch fragt nach.',
  shopping: 'Wir verkaufen etwas. Die Regie weiß was, der Preis steht am Produkt.',
  weather: 'Das Wetter macht ihr selbst. Die Regie weiß, was an dem Ort los ist.',
  quiz: 'Quiz. Zwei stehen am Pult und sehen neben jeder Antwort ein Zeichen. Welches stimmt, weiß nur die Regie. Der Rest zeigt es ihnen.',
  outside: 'Wir gehen auf die Straße. Mikro und Kamera raus, und die Regie sagt, wen ihr fragt.',
  'act:quiz': 'Kreuzverhör. Der Gast wird gefragt, die Regie kennt die Antwort, das Studio hält das Schild.',
  'act:magic': 'Zaubertrick. Der Gast lenkt ab, ihr schmuggelt geduckt.',
  'act:tower': 'Der Gast baut einen Turm. Die Regie kennt die Reihenfolge, ihr bringt die Stücke.',
  'act:juggle': 'Der Gast jongliert. Ihr werft zu, was das Publikum sehen will.',
  change: 'Umbau. Die alte Kulisse ins Lager, die neue auf die Bühne. Erst den Vorhang aufziehen, zu zweit geht es schneller.',
};
const keyOf = (q) => (q.id === 'guest' ? `act:${q.act}` : q.id);
export const titleOf = (q) => (q.id === 'basics' ? 'Grundlagen' : q.id === 'guest' ? ACT_NAMES[q.act] : RUBRICS[q.id].name);

const setOf = (q) => RUBRICS[q.id]?.set ?? null;
const stands = (s, want) => s.sets.every((k) => k.at === (k.id === want ? 'stage' : 'depot'));
const playable = (s, q) => q.id !== 'guest' || s.players.length >= 3; // ohne drei Leute gibt es keine Bühne für den Gast
// Die Umbauprobe kommt direkt vor die erste Probe mit Kulisse, sonst ans Ende
export function order(probes) {
  const change = probes.find((q) => q.id === 'change'), rest = probes.filter((q) => q !== change), i = rest.findIndex(setOf);
  return change ? rest.toSpliced(i < 0 ? rest.length : i, 0, change) : rest;
}
// Was die Umbauprobe aufbaut: die Kulisse der nächsten Probe, sonst die erste, die die Sendung braucht
const needed = (probes, rundown) => setOf(probes.find(setOf) ?? {}) ?? firstSet(rundown) ?? 'kitchen';
// Die Kulisse zu Beginn des Vorlaufs. Wird der Umbau geprobt, steht eine andere da als die, die gleich gebraucht wird
export function opening(s) {
  const need = needed(s.probes, s.rundown), other = [...s.rundown.map(setOf), 'kitchen', 'stand'].find((id) => id && id !== need);
  return s.probes.some((q) => q.id === 'change') ? other : s.probes.some(setOf) ? need : RUBRICS[s.rundown.find((g) => RUBRICS[g.id].slot)?.id]?.set;
}
// Welche Kulisse jetzt auf die Bühne gehört. Vor der Umbauprobe bleibt alles stehen
export function wanted(s) {
  const now = onStage(s), rundown = s.pre.rundown ?? s.rundown, queue = s.pre.queue.filter((q) => playable(s, q)), first = setOf(rundown.find((g) => RUBRICS[g.id].slot) ?? {});
  if (queue.some((q) => q.id === 'change')) return now;
  return setOf(queue.find(setOf) ?? {}) ?? first ?? (now === firstSet(rundown) ? now : null);
}

// Ein Schritt ist geschafft, und zwar von der Crew
function solved(s, probe) {
  const st = s.stage;
  if (probe.id === 'basics') return ['cut', 'level', 'mood'].every((k) => probe.done[k]);
  if (probe.id === 'change') return !s.curtain.open && stands(s, s.change.next);
  if (!st) return false;
  if (st.kind === 'cooking') return st.log.some((ok, i) => ok && !(st.chef && st.recipe[i].startsWith('stir')));
  if (st.kind === 'shopping' || st.kind === 'weather') return st.n >= 1 && ['pause', 'done'].includes(st.phase);
  if (st.kind === 'contest') return st.phase === 'pause' && st.result !== null && st.who[st.result] !== 'lady';
  if (st.kind === 'outside') return st.log.some(Boolean);
  if (st.act === 'tower') return (st.tower?.length ?? 0) >= 1;
  if (st.act === 'juggle') return (st.air?.length ?? 0) >= 2;
  return st.phase === 'show' && st.step === 'pause';
}
const STAGELESS = ['basics', 'change']; // sie brauchen keine Rubrik auf der Bühne
const deserted = (s) => s.stage?.kind === 'contest' && !s.stage.who.some((id) => s.players.some((p) => p.id === id)); // am Quizpult steht niemand mehr aus der Crew
const lost = (s, q) => !STAGELESS.includes(q.id) && (!s.stage || ['done', 'sub', 'back'].includes(s.stage.phase) || deserted(s)); // vorbei, ohne dass es geklappt hat

// Woran die Crew gerade hängt: Nummer des Rufs in hostProbeHint, sonst null
const ACT_HINTS = { quiz: 13, magic: 14, tower: 15, juggle: 16 };
function stuck(s, probe) {
  const st = s.stage;
  if (probe.id === 'basics') { const i = ['cut', 'level', 'mood'].findIndex((k) => !probe.done[k]); return i < 0 ? null : i; }
  if (probe.id === 'change') return stands(s, s.change.next) ? 21 : s.curtain.open ? 18 : 17;
  if (!st) return null;
  if (st.kind === 'contest') return !['call', 'ask'].includes(st.phase) ? null : st.who.some((id, k) => id && !st.ready[k]) ? 8 : 9;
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
  while (q && !playable(s, q)) q = s.pre.queue.shift();
  s.change = null;
  s.pre.probe = q ? { ...q, step: 'intro', left: INTRO, votes: [], done: {} } : null;
  if (!q) return;
  s.pre.probe.quiet = s.t + INTRO; // was die Rubrik beim Öffnen sagen will, wartet, bis er erklärt hat
  open(ctx, s.pre.probe);
  say(ctx, s.pre.probe, 'hostProbe', Object.keys(EXPLAIN).indexOf(keyOf(q)), INTRO);
}
// quiet: Bis dahin redet er, und nichts fällt ihm ins Wort
function say(ctx, probe, pool, i, ms) {
  probe.quiet = 0;
  ctx.speak(pool, i);
  probe.quiet = ctx.s.t + ms;
}
// Quiz: Nach jeder Frage, die niemand aus der Crew wusste, wird er deutlicher
function coach(ctx, probe) {
  const st = ctx.s.stage;
  if (st?.kind !== 'contest' || st.phase !== 'pause' || probe.solved || probe.told === st.n) return;
  probe.told = st.n;
  say(ctx, probe, 'hostProbeHint', probe.missed ? 20 : 19, HINT);
  probe.missed = true;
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
  else if (probe.id === 'change') ctx.openChange(needed(s.pre.queue, s.pre.rundown ?? s.rundown));
  else ctx.openStage(probe.id, probe.act);
}
export function tick(ctx, dt) {
  const { s } = ctx, p = s.pre;
  if (p.at < CROWD_SEATED || (!p.probe && (!p.queue.length || p.at < p.talk))) return false; // die erste Probe wartet, bis er ausgeredet hat
  if (!p.probe) { p.talk = 0; p.ready = []; next(ctx); return true; }
  const probe = p.probe;
  s.t += dt;
  p.talk = probe.quiet > s.t ? p.at + 1 : 0; // sein Mund bewegt sich, solange er redet (world.js)
  if (probe.step === 'dark') {
    probe.left -= dt; probe.since += dt;
    const ready = settle(ctx, dt, probe);
    if (probe.left > 0 || probe.quiet > s.t) return true;
    if (ready) next(ctx);
    else if (!probe.bridged) { probe.bridged = true; say(ctx, probe, 'hostProbeMove', (s.pre.moved = (s.pre.moved ?? -1) + 1), BRIDGE); }
    return true;
  }
  if (probe.id !== 'change') interns.tick(s, dt, onStage(s));
  if (s.players.length && s.players.every((q) => probe.votes.includes(q.id))) { leave(ctx); return true; } // wer noch da ist, hat abgestimmt: auch wenn die Abstimmung vor einem Abgang war
  if (probe.step === 'intro' && (probe.left -= dt) <= 0) probe.step = 'try';
  if (probe.id === 'basics') {
    if (s.live === s.facing) probe.done.cut = true;
    if (Math.abs(s.level) <= 0.4) probe.done.level = true;
    if (s.mood >= 0.9) probe.done.mood = true;
  } else if (probe.id === 'change') {
    ctx.changing(dt);
  } else {
    stageOf(s)?.tick(ctx, dt, false);
    ctx.hostWalks(dt);
    if (s.stage && stageOf(s)?.task?.(s)) s.stage.left = s.stage.total; // ohne Uhr: Wer auf die Crew wartet, wartet ewig
    if (lost(s, probe) && !probe.solved && !solved(s, probe)) { // der Gerufene ist gegangen: nach dem Umbau noch einmal
      if (playable(s, probe)) s.pre.queue.unshift({ id: probe.id, ...(probe.act && { act: probe.act }) });
      leave(ctx); return true;
    }
  }
  probe.solved ||= solved(s, probe); // auch was die Crew schon während der Erklärung schafft, zählt
  coach(ctx, probe);
  if (probe.step === 'try' && probe.solved) leave(ctx, true);
  else if (probe.step === 'try') nudge(ctx, probe, dt);
  return true;
}
// Zwischen zwei Proben: Alle gehen an ihren Platz, die Praktikanten bauen um. true: Es kann weitergehen
function settle(ctx, dt, probe) {
  const { s } = ctx, want = wanted(s), last = !s.pre.queue.some((q) => playable(s, q)), h = s.host, quick = probe.since > HURRY;
  if (!stands(s, want) && !(s.change?.phase === 'on' && s.change.next === want)) ctx.openChange(want);
  ctx.changing(dt);
  const placed = interns.tick(s, dt, want, quick, last);
  ctx.hostWalks(dt);
  if (s.lady && !guestAt(s.lady, s.t, s.lady.desk === undefined ? undefined : deskPath(s.lady.desk))) s.lady = null;
  if (s.chef && !guestAt(s.chef, s.t, CHEF_PATH)) s.chef = null;
  return placed && h.at === 'desk' && !h.way && !s.lady && !s.chef && (!last || interns.gone(s));
}
function leave(ctx, praise) {
  const { s } = ctx, probe = s.pre.probe;
  Object.assign(probe, { step: 'dark', left: praise ? PRAISE : DARK, since: 0, quiet: 0 }); // vor dem Abbau: Was dabei schiefgeht, kommentiert er nicht
  ctx.closeStage();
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
  if (probe.step === 'dark') {
    const next = v.pre.queue.find((q) => playable(v, q)), build = v.change?.phase === 'on' ? ' Die Praktikanten bauen um, ihr dürft mit anpacken.' : '';
    return [{ key: 'probeDark', text: `${next ? `Gleich: ${titleOf(next)}.` : 'Gleich beginnt die Sendung.'}${build}` }];
  }
  const n = v.players.filter((p) => probe.votes.includes(p.id)).length;
  return [
    { key: `probe${keyOf(probe)}`, kind: 'freeze', text: `Probe: ${titleOf(probe)}. ${EXPLAIN[keyOf(probe)]}` },
    { key: 'probeSkip', text: `Ohne Uhr, Fehler kosten nichts. Kennt ihr das? Alle Daumen hoch (Taste 2) überspringt: ${n} von ${v.players.length}.` },
  ];
}
