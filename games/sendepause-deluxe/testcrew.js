// Eine Crew zum Testen und ein Team, das ganze Sendungen durchspielt
import assert from 'node:assert/strict';
import { createGame } from './rules.js';
import { COLORS, PROPS } from './mishaps.js';
import * as L from './layout.js';
import { onChair } from './guest.js';
import { stays } from './carry.js';
import { running, TOOLS } from './weather.js';
import { onScreen, poseFor, shooting } from './cameras.js';
import { onMark } from './actor.js';
import { needs, SMOKE } from './cooking.js';
import { atDesk, LADY } from './contest.js';
import { presenter } from './standin.js';
import { crew as outdoors, LADY as KRAWUTTKE, wanted } from './outside.js';
import { overdue } from './overtime.js';
import { EMOTES } from '../../core/gestures/emotes.js';

export const rng = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
export const PLAIN = ['intro', 'cooking', 'guest', 'finale'];
export const crew = (n, seed = 7, level = 'normal', events = true, rundown = events ? null : PLAIN, act = events ? undefined : null, spots = events, plan = null, acting = events) => {
  const g = createGame(rng(seed), { events, rundown, act, spots, acting });
  for (let i = 0; i < n; i++) g.join('p' + i, 'P' + i);
  g.setDifficulty(level);
  if (plan) g.setPlan(plan);
  g.start();
  return g;
};
// Wer nicht gebunden ist und den Knopf am Pult drücken darf. Gebunden sind Sessel, Pult, Kulisse und Tisch
export const unbound = (g) => g.s.players.filter((q) => q.id !== onChair(g.s) && q.id !== onMark(g.s) && q.id !== presenter(g.s) && !atDesk(g.s, q.id));
const THUMBS = EMOTES.findIndex((e) => e.id === 'thumbs');
export const propOf = (id) => 'prop' + PROPS.findIndex((x) => x.id === id);
const otherProp = (id) => propOf(PROPS[(PROPS.findIndex((x) => x.id === id) + 1) % PROPS.length].id);
export const priceOf = (g, right = true) => 'price' + g.s.stage.options.findIndex((o) => (o === g.s.stage.tags[g.s.stage.want]) === right);

// Spielt Sendungen mit n Leuten, die je eine Sache gleichzeitig machen, dafür Laufzeit brauchen und Fehler machen
const DURATION = { goat: 9, fire: 9, parcel: 10, camera: 6, prop: 11, aim: 6, blackout: 7, fan: 8, sneeze: 3, curse: 3, cut: 3.5, level: 3, mood: 4, dirty: 6, sell: 10, film: 1.5, call: 5, quiz: 10, magic: 11, tower: 7, juggle: 7, haul: 10, weather: 9, desk: 5, contest: 8, mark: 5, cook: 7, stir: 3, hot: 2.5, standin: 5, cue: 2.4, gear: 9.5, ask: 4.5, turn: 1, shoo: 4 };
// Ein eingespieltes Team erledigt den nächsten Schritt des Auftritts
export const perform = (g, p, act, ok = true) => {
  const st = g.s.stage, home = { x: p.x, z: p.z, yaw: 0 };
  if (st?.kind !== 'guest') return;
  if (act === 'call') { if (st.phase === 'call') { g.move(st.who, { ...L.GUEST_OUT, yaw: 0 }); g.act(st.who, 'chair'); } return; }
  if (st.phase !== 'show') return;
  const item = p.item; p.item = null;
  if (act === 'quiz' && st.step === 'ask') { g.act(p.id, 'sign' + (ok ? st.signs.indexOf(st.right) : (st.signs.indexOf(st.right) + 1) % st.signs.length)); g.move(p.id, { x: 1, z: 1, yaw: 0 }); g.act(st.who, 'read', p.id); }
  if (act === 'magic' && st.step === 'ask') { g.act(p.id, propOf(st.want)); g.move(p.id, { ...L.UNDER, z: -3.3, yaw: 0, low: true }); g.act(st.who, 'emote', 0); g.act(p.id, 'hide'); g.act(st.who, 'pull'); }
  if (act === 'tower') { g.act(p.id, propOf(st.order[st.tower.length])); g.move(p.id, { ...L.GUEST_OUT, yaw: 0 }); g.act(p.id, 'stack'); }
  if (act === 'juggle' && st.wish) { g.act(p.id, propOf(st.wish)); g.move(p.id, { x: 1, z: -1, yaw: 0 }); g.act(p.id, 'toss'); }
  p.item = item;
  g.move(p.id, home);
};

// Löst die verlangten Effekte aus, so wie es ein eingespieltes Team tut
export const brew = (g, p, needs) => {
  for (const e of needs) {
    const i = TOOLS.findIndex((x) => x.effect === e), home = { x: p.x, z: p.z, yaw: 0 };
    if (i < 0) { g.act(p.id, e); continue; }
    p.item = null; g.act(p.id, 'tool' + i); g.move(p.id, { x: 5, z: -3, yaw: 0, low: true }); g.act(p.id, 'pour'); p.item = null; g.move(p.id, home);
  }
};
// Der Vorsager zeigt das Zeichen einem Kandidaten, der hinschaut und danach antwortet
export const look = (p, q) => Math.atan2(p.x - q.x, p.z - q.z);
export const whisper = (g, p, ok) => {
  const st = g.s.stage, c = st?.kind === 'contest' && st.phase === 'ask' && g.s.players.find((q) => st.who.some((w, k) => w === q.id && !st.out[k]));
  if (!c) return;
  if (!ok) return g.act(c.id, 'answer' + (st.right + 1) % 3);
  g.move(p.id, { x: 5, z: 2.8, yaw: 0 }); g.move(c.id, { ...c, yaw: look(c, p) }); g.act(p.id, 'emote', st.sign); g.tick(50);
  if (st.phase === 'ask') g.act(c.id, 'answer' + st.lit[st.who.indexOf(c.id)]);
};
// Schiebt eine Kulisse bis kurz vors Ziel, einrasten muss sie von selbst
const haul = (g, p, id) => {
  const c = g.s.change, k = g.s.sets.find((q) => q.id === id), goal = id === c.next ? L.SET_SPOT : L.DEPOT[id], home = { x: p.x, z: p.z, yaw: 0 };
  if (c.phase !== 'on' || k.at === (id === c.next ? 'stage' : 'depot')) return;
  const pull = () => { g.move(p.id, { x: L.CURTAIN.x - 0.6, z: L.CURTAIN.z, yaw: 0 }); g.act(p.id, 'curtain'); };
  if (!g.s.curtain.open) pull();
  g.move(p.id, { x: k.x - 1.3, z: k.z, yaw: 0 }); g.act(p.id, 'grab', id);
  if (k.holders.length) { Object.assign(k, { x: goal.x - 0.5, z: goal.z }); g.move(p.id, { x: goal.x - 1.8, z: goal.z, yaw: 0 }); g.tick(50); g.act(p.id, 'letgo'); }
  if (g.s.curtain.open) pull();
  g.move(p.id, home);
};

// Straße: Mikro und Kamera nehmen, die richtige Person fragen, das Mikro halten, den Störenfried wegschicken
export const report = (g, p, what, ok) => {
  const st = g.s.stage, to = (id, at) => g.move(id, { x: at.x, z: at.z, yaw: Math.PI });
  if (st?.kind !== 'outside') return;
  if (what === 'gear' && ok) { if (st.op) { to(st.op, L.CAM_RACK); g.act(st.op, 'shoulder'); to(st.op, L.FIELD_HOME); } to(st.rep, L.CASE); g.act(st.rep, 'mic'); to(st.rep, { x: L.PASSERS[0].x, z: 2.5 }); }
  if (what === 'ask' && st.phase === 'find') {
    const i = ok ? wanted(st) : (wanted(st) + 1) % L.PASSERS.length, at = L.PASSERS[i];
    to(st.rep, { x: at.x - 0.85, z: at.z - 0.3 }); if (st.op) to(st.op, { x: at.x - 0.4, z: 1.4 });
    g.act(st.rep, 'ask' + i);
  }
  if (what === 'turn' && ok && st.phase === 'talk' && (st.mic === 'self') !== (st.turn === 'rep')) g.act(st.rep, 'turn');
  if (what === 'shoo' && ok && st.prank) { const id = st.op ?? p.id, q = g.s.players.find((x) => x.id === id), home = { x: q.x, z: q.z }; to(id, st.prank); g.act(id, 'shoo'); to(id, home); }
};

// Bringt die Zutat oder rührt, und dreht die Hitze herunter
export const dish = (g, p, what, ok = true) => {
  const st = g.s.stage, home = { x: p.x, z: p.z, yaw: 0 };
  if (st?.kind !== 'cooking' || (what !== 'cool' && needs(st) !== what) || (!ok && what === 'cool')) return;
  const cook = g.s.players.find((q) => q.id === st.who) ?? p;
  g.move(p.id, { x: 8.3, z: -3.6, yaw: 0 });
  if (what === 'cool') g.act(cook.id, what);
  else if (what.startsWith('stir')) g.act(cook.id, ok ? what : `stir${1 - Number(what.at(-1))}`);
  else { p.item = null; g.act(p.id, ok ? propOf(what) : otherProp(what)); g.act(p.id, 'feed'); if (st.who) g.act(st.who, 'throw'); }
  g.move(p.id, home);
};
export const simulate = (n, level, skill, runs = 40, plan = null) => {
  let survived = 0, rating = 0, events = 0, minutes = 0, breaks = 0, average = 0;
  const grades = new Map();
  for (let seed = 1; seed <= runs; seed++) {
    const g = crew(n, seed * 97 + n, level, true, null, undefined, true, plan), z = rng(seed * 31 + n), jobs = new Map(), ids = new Set();
    let since = null, thumbed = false; // Werbepause: seit wann sie läuft und ob alle schon Daumen hoch zeigen
    const finish = (job, ok) => {
      g.s.players.forEach((q) => { if (stays(q.item)) q.item = null; }); // Reste eines misslungenen Zugs, sonst blockiert das Regal den Rest der Show
      const m = job.m, p = g.s.players.find((q) => ![g.s.stage?.who].flat().includes(q.id) && q.id !== presenter(g.s)) ?? g.s.players[0];
      if (!m) {
        if (job.cue) { const st = g.s.standin; if (st?.phase === 'play' && st.n === job.cue && !(st.gap > 0)) g.act(st.who, 'emote', ok ? st.emote : (st.emote + 1) % 6); return; }
        if (job.whisper) return whisper(g, p, ok);
        if (job.out) return report(g, p, job.out, ok);
        if (!ok) {
          if (job.act === 'quiz') return perform(g, p, job.act, false);
          if (job.dish) return dish(g, p, job.dish, false);
          if (job.key === 'level') return g.act(p.id, g.s.level > 0 ? 'louder' : 'quieter');
          if (job.key === 'cut') { const r = g.s.speaker === 'field' ? 3 : g.s.speaker === 'host' && shooting(g.s).includes(g.s.facing) ? g.s.facing : shooting(g.s)[0] ?? 0; return g.act(p.id, 'cut' + (r + 1) % 3); }
          if (String(job.key).startsWith('sell') && g.s.stage?.phase === 'offer' && 'sell' + g.s.stage.n === job.key) { g.act(p.id, propOf(g.s.stage.want)); g.act(p.id, 'host'); g.act(p.id, priceOf(g, false)); }
          return;
        }
        if (job.desk) { for (const [k, id] of (g.s.stage?.kind === 'contest' ? g.s.stage.who : []).entries()) if (g.s.players.some((q) => q.id === id)) { g.move(id, { ...L.DESKS[k], yaw: Math.PI }); g.act(id, 'desk'); } return; }
        if (job.act) return perform(g, p, job.act);
        if (job.sky) return brew(g, p, g.s.stage?.kind === 'weather' && g.s.stage.phase === 'ask' ? g.s.stage.needs : []);
        if (job.haul) return haul(g, p, job.haul);
        if (job.key === 'mark') { if (g.s.stage?.phase === 'call' && g.s.stage.spot) { g.move(g.s.stage.who, { ...g.s.stage.spot, yaw: 0 }); g.act(g.s.stage.who, 'mark'); } return; }
        if (job.dish) return dish(g, p, job.dish);
        if (job.key === 'standin') { g.move(p.id, { ...L.HOST, yaw: 0 }); g.act(p.id, 'table'); return g.move(p.id, { x: 5, z: 2.8, yaw: 0 }); }
        if (String(job.key).startsWith('sell') && g.s.stage?.phase === 'offer' && 'sell' + g.s.stage.n === job.key) { g.act(p.id, propOf(g.s.stage.want)); g.act(p.id, 'host'); g.act(p.id, priceOf(g)); }
        if (job.key === 'cut') g.act(p.id, 'cut' + (g.s.speaker === 'field' ? 3 : g.s.speaker === 'host' && shooting(g.s).includes(g.s.facing) ? g.s.facing : shooting(g.s)[0] ?? 0));
        if (job.key === 'aim') { const i = [0, 1, 2].find((k) => k !== g.s.live && !g.s.cams[k].broken && !g.s.cams[k].dirty) ?? 0; Object.assign(g.s.cams[i], poseFor(i, onScreen(g.s))); }
        if (job.key === 'level') g.act(p.id, g.s.level > 0 ? 'quieter' : 'louder');
        if (job.key === 'mood') g.act(p.id, 'lever');
        if (job.key === 'dirty') g.act(p.id, 'cam' + g.s.cams.findIndex((c) => c.dirty || c.broken));
        if (job.key === 'film') g.act(p.id, 'film');
        return;
      }
      if (!g.s.mishaps.includes(m)) return;
      const to = (q) => g.move(p.id, { x: q.x, z: q.z, yaw: 0 });
      if (!ok && !['curse', 'parcel', 'sneeze'].includes(m.type)) return;
      ({ goat() { to(m); g.act(p.id, 'goat'); to(L.EXIT); }, fire() { g.act(p.id, 'extinguisher'); g.act(p.id, 'fire'); },
        parcel() { g.act(p.id, 'cable' + COLORS.findIndex((c) => (c === m.answer) === ok)); }, camera() { g.act(p.id, 'cam' + m.cam); },
        prop() { g.act(p.id, 'prop' + PROPS.findIndex((x) => x.id === m.want)); g.act(p.id, 'host'); }, blackout() { g.act(p.id, 'fuse0'); g.act(p.id, 'fuse1'); },
        fan() { to(m); g.act(p.id, 'fan'); }, sneeze() { g.act(p.id, 'cut' + (g.s.facing + (ok ? 1 : 0)) % 3); }, curse() { g.act(p.id, 'beep', ok ? m.start + 0.05 : 0); } })[m.type]?.();
      if (p.item) p.item = null;
    };
    while (g.s.phase === 'running') {
      g.tick(100);
      if (g.s.phase !== 'running') break;
      if (g.s.t >= 3_600_000) assert.fail(`Sendung läuft seit 60 Minuten (${n} Leute, ${level}, Lauf ${seed})`);
      g.s.mishaps.forEach((m) => ids.add(m.id));
      // Werbepause: Ist eine Aufgabe länger als 25 s überzogen, ruft ein freier Spieler sie. Die Crew arbeitet weiter, nach 10 s zeigen alle Daumen hoch
      if (!g.s.ad) { since = null; thumbed = false; const late = overdue(g.s); if (late.length && Math.max(...late.map((t) => -t.left)) > 25_000 && unbound(g)[0]) { g.act(unbound(g)[0].id, 'adbreak'); if (g.s.ad) { breaks += 1 / runs; since = g.s.t; } } }
      else if (!thumbed && g.s.t - since >= 10_000) { thumbed = true; g.s.players.forEach((q) => g.act(q.id, 'emote', THUMBS)); }
      if (g.s.mishaps.some((m) => m.type === 'boss' && m.phase === 'on')) continue;
      for (const q of g.s.players) if (q.z < 2 && q.id !== onChair(g.s) && q.id !== onMark(g.s) && q.id !== presenter(g.s) && !outdoors(g.s).includes(q.id) && !atDesk(g.s, q.id) && !g.s.mishaps.some((m) => m.holder === q.id || m.holders?.includes(q.id))) g.move(q.id, { x: 5, z: 2.8, yaw: 0 }); // niemand bleibt im Bild stehen
      // Wer den Superfan im Griff hat, führt ihn zur Tür und erneuert den Griff, wenn er allein ist
      for (const m of g.s.mishaps) if (m.type === 'fan') for (const id of m.holders ?? []) {
        const q = g.s.players.find((x) => x.id === id); if (!q) continue;
        const dx = L.EXIT.x - q.x, dz = L.EXIT.z - q.z, d = Math.hypot(dx, dz) || 1, k = Math.min(d, 0.25) / d;
        g.move(id, { x: q.x + dx * k, z: q.z + dz * k, yaw: 0 });
        if (m.holders.length === 1 && m.grip < 1000) g.act(id, 'fan');
      }
      for (const [key, j] of jobs) if ((j.left -= 100) <= 0) { jobs.delete(key); finish(j, z() < skill); if (g.s.phase !== 'running') break; }
      if (g.s.phase !== 'running') break;
      const open = g.s.mishaps.filter((m) => m.phase === 'on' && DURATION[m.type] && !m.holders?.length).map((m) => ({ key: m.id, m, need: m.type === 'blackout' && n > 1 ? 2 : 1 }));
      if (g.s.stage?.phase === 'offer') open.push({ key: 'sell' + g.s.stage.n, need: n > 1 ? 2 : 1 });
      const gs = g.s.stage; if (gs?.kind === 'guest' && (gs.phase === 'call' || (gs.phase === 'show' && (gs.step === 'ask' || (gs.tower ?? gs.air)?.length < 4)))) { const act = gs.phase === 'call' ? 'call' : gs.act; open.push({ key: act + (gs.n ?? (gs.tower ?? gs.air)?.length ?? 0), act, need: act === 'call' ? 1 : 2 }); }
      if (gs?.phase === 'call' && gs.spot) open.push({ key: 'mark' });
      if (gs?.kind === 'cooking' && gs.phase === 'step' && !gs.alone) { const dish = needs(gs); open.push({ key: (dish.startsWith('stir') ? 'stir' : 'cook') + gs.log.length, dish, need: dish.startsWith('stir') ? 1 : Math.min(n, 2) }); }
      if (gs?.kind === 'cooking' && gs.hot > (n < 3 ? SMOKE : 500)) open.push({ key: 'hot', dish: 'cool' });
      const st = g.s.stage; if (st?.kind === 'clip' && (['wait', 'over', 'black'].includes(st.phase) || (st.phase === 'run' && st.left < 1600))) open.push({ key: 'film' });
      if (g.s.stage?.kind === 'weather' && g.s.stage.phase === 'ask' && !running(g.s.stage, g.s.t).length) open.push({ key: 'weather' + g.s.stage.n, sky: true, need: Math.min(n, 2) });
      if (gs?.kind === 'contest' && gs.phase === 'call') open.push({ key: 'desk', desk: true });
      if (gs?.kind === 'contest' && gs.phase === 'ask' && gs.who.some((w, k) => w && w !== LADY && !gs.out[k])) open.push({ key: 'contest' + gs.n, whisper: true, need: Math.min(2, n - 1) });
      const c = g.s.change; if (c?.phase === 'on') for (const id of [c.old, c.next]) if (id && g.s.sets.some((k) => k.id === id && k.at !== (id === c.next ? 'stage' : 'depot')) && !(id === 'kitchen' && g.s.mishaps.some((m) => m.type === 'fire')) && (id === c.old || !g.s.sets.some((k) => k.at === 'stage'))) open.push({ key: 'haul' + id, haul: id });
      if (gs?.kind === 'outside' && gs.rep !== KRAWUTTKE) {
        if (gs.phase === 'call') open.push({ key: 'gear', out: 'gear', need: 0 });
        if (gs.phase === 'find') open.push({ key: 'ask' + gs.n + gs.tried.length, out: 'ask', need: 1 });
        if (gs.phase === 'talk' && (gs.mic === 'self') !== (gs.turn === 'rep')) open.push({ key: 'turn' + gs.n, out: 'turn', need: 0 });
        if (gs.prank) open.push({ key: 'shoo', out: 'shoo', need: gs.op ? 0 : 1 });
      }
      const sub = g.s.standin;
      if (sub?.phase === 'call' && g.s.host.at === 'door' && L.distance(g.s.host, L.HOST) > 1.3) open.push({ key: 'standin' });
      if (sub?.phase === 'play' && !(sub.gap > 0)) open.push({ key: 'cue' + sub.n, cue: sub.n, need: n > 1 ? 1 : 0 });
      const sneezing = g.s.mishaps.some((m) => m.type === 'sneeze');
      const shown = shooting(g.s)[0] ?? -1;
      if (shown < 0 && g.s.speaker !== 'field' && !g.s.host.moving && !(sub && g.s.speaker === 'host')) open.push({ key: 'aim' });
      if (g.s.live !== (g.s.speaker === 'field' ? 3 : g.s.speaker === 'host' && shooting(g.s).includes(g.s.facing) ? g.s.facing : shown) && !sneezing && !(sub && g.s.speaker === 'host')) open.push({ key: 'cut' });
      if (Math.abs(g.s.level) > 0.3) open.push({ key: 'level' });
      if (g.s.mood < 0.4) open.push({ key: 'mood' });
      if (g.s.cams.some((c, i) => (c.dirty || c.broken) && !g.s.mishaps.some((m) => m.cam === i))) open.push({ key: 'dirty' });
      let busy = [...jobs.values()].reduce((sum, j) => sum + (j.need ?? 1), 0) + (onChair(g.s) || onMark(g.s) || presenter(g.s) ? 1 : 0) + g.s.players.filter((q) => atDesk(g.s, q.id)).length + outdoors(g.s).length + g.s.mishaps.reduce((n, m) => n + (m.holders?.length ?? 0), 0);
      for (const j of open) {
        if (jobs.has(j.key) || busy + (j.need ?? 1) > n) continue;
        busy += j.need ?? 1;
        jobs.set(j.key, { ...j, left: DURATION[j.haul ? 'haul' : j.m?.type ?? String(j.key).replace(/\d+$/, '')] * 1000 * (0.8 + z() * 0.5) });
      }
      for (const m of g.s.mishaps) if (m.type === 'applause' && m.left < 5000 && !m.tried) { m.tried = true; if (z() < skill) g.s.players.forEach((q) => g.act(q.id, 'clap')); }
    }
    events += ids.size / runs;
    rating += g.s.rating / runs;
    average += (g.s.newspaper?.average ?? g.s.rating) / runs;
    if (g.s.newspaper?.grade) grades.set(g.s.newspaper.grade, (grades.get(g.s.newspaper.grade) ?? 0) + 1);
    minutes += g.s.t / 60_000 / runs;
    if (g.s.rating > 0) survived += 1 / runs;
  }
  return { survived, rating, events, minutes, breaks, average, grade: [...grades].sort((a, b) => b[1] - a[1])[0]?.[0] };
};

// Lange Sendungen: least ist der Anteil, der mindestens durchkommt. Allein auf „hard“ darf man scheitern
export const long = (count, level, least) => {
  const row = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => simulate(n, level, 0.8, 20, { count, off: [], acts: [] }));
  console.log(`${count} ${level}`.padEnd(10), row.map((r, i) => `${i + 1}: ${Math.round(r.survived * 100)}%/${Math.round(r.rating)}`).join('  '));
  row.forEach((r, i) => {
    if (!i && level !== 'normal') return;
    // 20 Sendungen streuen stark: erst mit 200 nachmessen, dann durchfallen
    const survived = r.survived >= least ? r.survived : simulate(i + 1, level, 0.8, 200, { count, off: [], acts: [] }).survived;
    assert.ok(survived >= least - 1e-9, `${level} mit ${i + 1} Leuten`);
  });
};
