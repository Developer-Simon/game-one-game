// Reine Spielregeln: kein Netzwerk, kein 3D. Läuft nur beim Host.
import { TALK } from './speech/talk.js';
import { pull, worth } from './rating.js';
import { ANYTIME, COLORS, CURSES, LEVELS, MISHAPS, PROPS, SYMBOLS, tuning } from './mishaps.js';
import * as overtime from './overtime.js';
import { aged, buildRundown, cleanPlan, drawRundown, FAR_OFF, moveEnd, PLAN, RUBRICS, segmentAt, showTime } from './rundown.js';
import { EMOTES, VOICES } from '../../core/gestures/emotes.js';
import { CHEF_PATH, CROWD_SEATED, deskPath, distance, EXIT, GOAT_SPOT, PARCEL_SPOTS, roomOf, SEAT, SEAT_OUT, sendOff, SPAWNS } from './layout.js';
import * as shopping from './shopping.js';
import * as clip from './clip.js';
import * as guest from './guest.js';
import * as weather from './weather.js';
import * as contest from './contest.js';
import * as outside from './outside.js';
import * as preshow from './preshow.js';
import * as rehearsal from './rehearsal.js';
import * as spot from './spot.js';
import * as change from './change.js';
import * as flow from './flow.js';
import * as curtain from './curtain.js';
import { freshInterns } from './interns.js';
import * as doors from './doors.js';
import * as fan from './fan.js';
import * as punch from './punch.js';
import * as cameras from './cameras.js';
import * as carry from './carry.js';
import * as host from './host.js';
import * as cooking from './cooking.js';
import * as standin from './standin.js';
import * as adbreak from './adbreak.js';
import { createRecord } from './record.js';
import { cleanProfile, MAX_LEVEL, maxRubrics, suggestComplexity, unlocked } from './progress.js';
import { review } from './review.js';
import { onMark } from './actor.js';
import { addPlayer, applyPose, createSocial } from '../../core/players.js';

export { MAX_PLAYERS } from '../../core/players.js';
export const GREEN = 0.4;          // Tonpegel zwischen -GREEN und +GREEN ist gut
export const LOW_MOOD = 0.25;
export const BOSS_GRACE = 1200;
const POSTS = ['control', 'booth', 'crowd'];
const CLUTTER = -3, GOOD = 7, BAD = -12, CLAP_WINDOW = 1500, FUSE_WINDOW = 2500, EAT_TIME = 13_000;
const STAGES = { cooking, shopping, clip, guest, weather, quiz: contest, outside };

// events: false schaltet die zufälligen Pannen ab (für Tests)
// acting: false lässt Koch, Verkäufer und Wetterfrosch weg (für Tests)
// standins: der Moderator fällt aus, und jemand springt ein
// pre: Vorlauf mit Einlass, wenn der Regieplan ihn vorsieht
// act: legt den Auftritt des Gasts fest (null = immer Frau Krawuttke), spots: aus Versehen im Bild
const LAUGH_GAP = 3000, LAUGH_FULL = 20_000, WITTY_GAP = 14_000; // Lacher: Pause, volle Wirkung, Abstand zwischen zwei Prämien
export const clock = (s) => s.t + (s.pre?.at ?? 0); // im Vorlauf steht die Sendungsuhr

export function createGame(random = Math.random, { events = true, rundown = null, act, spots = events, acting = true, standins = events, pre = false, now = () => performance.now() } = {}) {
  const pick = (l) => l[Math.floor(random() * l.length)];
  const shuffle = (l) => l.map((x) => [random(), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
  let ages = {}; // Sendungen, seit denen eine Rubrik fehlt
  let plan = PLAN;
  // Gespeichert bleibt der Wunsch, gespielt wird höchstens so lang, wie das Level des Hosts erlaubt
  const count = (host) => Math.min(plan.count, maxRubrics(host ?? MAX_LEVEL));
  const draw = (players = 4, level = 'normal', gate, unknown, host) => (rundown ? buildRundown(rundown, 0, players, level) : drawRundown(random, ages, players, { ...plan, count: count(host) }, level, gate, unknown));
  const s = { phase: 'lobby', players: [], round: 0, newspaper: null, difficulty: 'normal', social: [], plan, talks: 0, complexity: MAX_LEVEL, suggestion: null, rundown: draw() };
  // Komplexität: was das Level der Crew freigibt. Ohne Profil ist alles offen (wie bisher)
  const can = (key) => unlocked(key, s.complexity);
  let wish = null; // Wunsch des Hosts, nur bis zum Ende der Sendung gültig
  const met = new Set(); // Rubriken, Auftritte und Pannen, die in dieser Sendung vorkamen
  // Nach jeder Änderung an der Crew: Vorschlag und geltende Komplexität
  const rate = () => {
    if (s.phase === 'running') return; // mitten in der Sendung ändert sich nichts, auch wenn jemand geht
    const known = s.players.filter((p) => p.level);
    if (!known.length) { s.suggestion = null; s.complexity = MAX_LEVEL; return; }
    const host = s.players[0].level ?? MAX_LEVEL;
    s.suggestion = suggestComplexity(known, host);
    s.complexity = Math.min(wish ?? s.suggestion.value, host, MAX_LEVEL);
  };
  let probeSeg = null, before = null; // Probe im Vorlauf: ihre Rubrik und der Stand der Sendung davor
  const segment = () => probeSeg ?? segmentAt(s.rundown, s.t);
  let record = createRecord(); // eine pro Sendung, neu in start()
  let speakIn = 0, part = 0, counter = 0, turnIn, drift, driftIn, wrongFor, cutBy;
  let tune = tuning(1, 'normal'), nextAt, queue, queueOf, lastType, applauded, onStage = null, onSeg = null, visit = null;

  const fresh = () => Object.assign(s, {
    t: 0, rating: 50, news: [], mishaps: [], facing: 1, live: 1, level: 0, mood: 0.8,
    cams: cameras.freshCams(), field: cameras.freshField(), ops: [], host: host.freshHost(), lostFor: 0, moanAt: 0, speaker: 'host', trouble: { picture: false, sound: false, crowd: false },
    coffeeAt: 0, laughAt: 0, laughed: -LAUGH_FULL, wittyAt: 0, laughs: 0, danceAt: 0, stage: null, seat: null, lady: null, line: null, spot: null, spots: 0, spotAt: 0, master: null,
    standin: null, standins, leaving: null, outs: 0, pre: null, ad: null, help: null, ...punch.freshTable(), acts: null, novel: [], probes: [],
    change: null, chef: null, interns: freshInterns(), sets: change.place(s.rundown), curtain: curtain.freshCurtain(), doors: doors.freshDoors(),
  });
  fresh();

  const assignPosts = () => {
    const n = s.players.length;
    s.players.forEach((p) => { p.posts = []; });
    if (n === 2) { // die Regie hat am meisten zu tun und bleibt allein
      [['control'], ['booth', 'crowd']].forEach((jobs, i) => s.players[(i + s.round) % 2].posts.push(...jobs));
      return;
    }
    for (let i = 0; n && i < Math.max(n, 3); i++) s.players[i % n].posts.push(POSTS[(i + s.round) % 3]);
  };
  const say = (text, good, type, name, item) => {
    s.news = [{ id: ++counter, text: name ? `${name} ${text}` : text, good, type, item }, ...s.news].slice(0, 5);
    if (!good && s.pre?.probe) rehearsal.mistake(ctx);
  };
  const score = (n, own = false) => { if (s.pre) return; if (s.ad && !own) return; s.rating = Math.max(0, Math.min(100, s.rating + (n > 0 ? n * worth(s.rating) : n))); }; // in der Werbepause zählt nur die Pause selbst, Erfolge zählen weniger je höher die Quote
  const find = (type) => s.mishaps.find((m) => m.type === type);
  const active = (type) => { const m = find(type); return m?.phase === 'on' ? m : undefined; };
  const bound = (id) => guest.onChair(s) === id || contest.atDesk(s, id) || onMark(s) === id || standin.presenter(s) === id; // sitzt im Sessel, steht am Quizpult, an der Kulisse oder am Tisch
  // Was Spieler miteinander machen: Emotes, High five, Schubsen, Weitergeben, Soundboard. Bewegung und Ton entstehen bei jedem selbst.
  const soc = createSocial(s, {
    now, roomOf, canGive: (p, mate) => !outside.GEAR.includes(p.item) && !bound(mate.id), canPush: (p, mate) => s.seat !== mate.id && !bound(mate.id),
  });
  const cameraOk = (i) => !s.cams[i].broken && !s.cams[i].dirty;

  const timeOf = (type) => Math.round(MISHAPS[type].time * (MISHAPS[type].fixed ? 1 : type === 'curse' ? Math.max(0.85, Math.min(1.15, tune.time)) : tune.time));
  // Eine Panne, die die Crew zum ersten Mal sieht, bekommt doppelte Zeit. Die Vorwarnung bleibt gleich
  const timeFor = (type) => timeOf(type) * (s.novel.includes(type) ? 2 : 1);
  // Niesen und Fluchen warnen auf leichter Stufe länger, die Zeit zum Lösen bleibt gleich
  const warnOf = (type) => Math.round((MISHAPS[type].warn ?? 0) * (['sneeze', 'curse'].includes(type) ? Math.max(1, tune.task) : 1));
  // Reicht eine Panne in eine Rubrik hinein, die sie nicht verträgt?
  const blocked = (type) => { if (s.standin && standin.WITH_HOST.includes(type)) return true; const until = s.t + warnOf(type) + timeFor(type); return s.rundown.some((g) => g.until > s.t && g.from < until && RUBRICS[g.id].avoid?.includes(type)); };
  // Erst die Pannen, die zum Teil der Sendung passen, danach allgemeine
  const nextType = () => {
    const now = segment(), ok = (t) => t !== lastType && !find(t) && !blocked(t) && can(t) && !(s.novel.includes(t) && s.mishaps.length);
    if (now.calm) return null;
    if (queueOf !== now.n) { queueOf = now.n; queue = shuffle(now.pool); }
    if (!queue.some(ok)) queue = shuffle(ANYTIME);
    const i = queue.findIndex(ok);
    return i < 0 ? null : queue.splice(i, 1)[0];
  };

  const spawn = (type) => {
    if (!can(type) || find(type) || (s.novel.includes(type) && s.mishaps.length)) return; // eine neue Panne kommt allein
    if (type === 'prop' && s.handed) return; // die letzte Pointe ist noch nicht vorbei
    const def = MISHAPS[type];
    met.add(type);
    const m = { id: ++counter, type, phase: def.warn ? 'warn' : 'on', left: warnOf(type) || timeFor(type) };
    if (s.novel.includes(type)) { m.novel = true; s.novel = s.novel.filter((x) => x !== type); }
    m.total = m.left;
    if (type === 'goat') Object.assign(m, { x: EXIT.x + 1.5, z: EXIT.z, eaten: 0, holder: null });
    if (type === 'curse') Object.assign(m, { sentence: pick(CURSES), start: 0.42 + random() * 0.38, width: 0.13 });
    if (type === 'parcel') {
      const colors = shuffle(COLORS), i = Math.floor(random() * SYMBOLS.length);
      Object.assign(m, { spot: Math.floor(random() * PARCEL_SPOTS.length), symbol: SYMBOLS[i], colors, answer: colors[i] });
    }
    if (type === 'fan') Object.assign(m, { x: EXIT.x, z: EXIT.z, node: -1, off: false, cling: false, held: 0, startled: 0, holders: [], ring: null, screams: 0 });
    if (type === 'prop') m.want = pick(PROPS).id;
    if (type === 'blackout') m.fuses = {};
    if (type === 'camera') {
      const working = [0, 1, 2].filter(cameraOk);
      if (!working.length) return;
      m.cam = working.includes(s.live) ? s.live : pick(working);
      s.cams[m.cam].broken = true;
    }
    s.mishaps.push(m);
  };

  const openActs = () => {
    const all = Object.keys(guest.ACTS).filter((a) => can('act:' + a)), on = all.filter((a) => !s.plan.acts.includes(a));
    return on.length ? on : all;
  };
  // Kennen es alle, die ein Profil haben? Ohne Profil zählt als gekannt, wie bisher
  const knows = (key) => s.players.every((p) => !p.seen || p.seen.includes(key));
  const newActs = () => (s.players.length >= 3 ? openActs().filter((a) => !knows('act:' + a)) : []);
  // Rubriken, die für diese Crew neu sind. Der Studiogast nur, wenn es gar keinen bekannten Auftritt gibt
  const unknownRubrics = () => Object.keys(RUBRICS).filter((id) => RUBRICS[id].slot && can(id)
    && (id === 'guest' && openActs().length ? s.players.length >= 3 && openActs().every((a) => !knows('act:' + a)) : !knows(id)));
  // Nach dem Auslosen: was geprobt wird und welche Auftritte der Gast zeigen darf
  const planProbes = () => {
    const rated = s.players.some((p) => p.level), ids = [...new Set(s.rundown.map((g) => g.id))].filter((id) => RUBRICS[id].slot);
    const open = unknownRubrics(), list = ids.filter((id) => open.includes(id)).map((id) => ({ id })), acts = newActs();
    let act = null;
    if (ids.includes('guest') && acts.length && (open.includes('guest') || list.length < 2)) act = pick(acts);
    if (act) { const i = list.findIndex((x) => x.id === 'guest'); if (i < 0) list.push({ id: 'guest', act }); else list[i].act = act; }
    s.acts = rated ? [...openActs().filter((a) => !acts.includes(a)), ...(act ? [act] : [])] : null;
    const rebuilds = s.rundown.some((g) => g.id === 'change') && !knows('change'); // wie die Grundlagen zusätzlich zu den zwei Rubriken
    s.probes = rated && pre ? [...(knows('basics') ? [] : [{ id: 'basics' }]), ...(rebuilds ? [{ id: 'change' }] : []), ...list.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))] : [];
    s.novel = Object.keys(MISHAPS).filter((t) => can(t) && !knows(t));
    s.probes = rehearsal.order(s.probes);
    if (s.probes.length) s.sets = change.setUp(rehearsal.opening(s));
  };
  const end = () => {
    wish = null;
    const played = s.rundown.filter((g) => RUBRICS[g.id].slot && (s.rating > 0 || g.until <= s.t));
    const xp = { rubrics: played.length, met: [...met, 'basics', ...(s.spots ? ['spot'] : []), ...(s.outs ? ['standin'] : [])] };
    s.newspaper = { ...review(record.data(s), { level: s.difficulty, rating: Math.round(s.rating), master: s.master }), xp };
    s.players.forEach((p) => { p.item = null; });
    s.mishaps = [];
    s.stage = null;
    s.seat = null;
    s.lady = s.line = s.spot = s.standin = null;
    s.ad = null;
    Object.assign(s, punch.freshTable());
    s.phase = 'over';
    rate(); // nach der Sendung gilt der Vorschlag für die jetzige Crew
  };

  const resolve = (m, good, player) => {
    const def = MISHAPS[m.type];
    s.mishaps = s.mishaps.filter((x) => x !== m);
    record.mishap(m, good ? 'solved' : 'bad', good && player ? [player.id] : []);
    score(good ? GOOD : BAD * tune.bad);
    say(good ? def.good : def.bad, good, m.type, m.type === 'boss' && !good ? player?.name : null, m.want);
    if (m.type === 'fire') s.players.forEach((p) => { if (p.item === 'extinguisher') p.item = null; });
    if (m.type === 'sneeze' && !good && s.cams[s.live]) s.cams[s.live].dirty = true;
    if (m.type === 'goat' && !good && s.rating > 0) spawn('camera');
    if (m.type === 'fire' && !good) standin.hurt(s, 'fire');
  };
  const ctx = {
    s, random, pick, shuffle, score, say, get tune() { return tune; },
    credit: (id) => record.credit(id),
    fail: (text, label = segment().name) => record.moment(s.t, label, text),
    slip: (area) => record.slip(area), missed: () => record.missed(), rescued: (keys) => record.rescued(keys),
    acting, spawn: (type) => { if (!s.pre) spawn(type); }, get segment() { return segment(); },
    forced: act, speak: (pool, i) => {
      if (s.pre?.probe?.quiet > s.t && !outside.FIELD_POOLS.includes(pool)) return false; // in der Probe redet er aus, die Straße hat ihre eigenen Stimmen
      s.line = { id: ++counter, pool, i };
      return true;
    }, // Satz des Moderators, bei allen derselbe
    rehearse: (dt) => rehearsal.tick(ctx, dt), hostWalks: (dt) => host.tick(ctx, dt),
    // Eine Probe stellt ihre Rubrik allein auf die Bühne. Danach kommt alles wieder so, wie es vorher war
    openStage(id, act) {
      before ??= { cast: s.cast, asked: s.asked, lastAct: s.lastAct, talks: s.talks, leaving: s.leaving, acts: s.acts };
      s.pre.rundown ??= s.rundown;
      probeSeg = { ...RUBRICS[id], id, n: -1, from: 0, until: FAR_OFF };
      s.rundown = [probeSeg];
      if (act) { s.acts = [act]; s.lastAct = null; }
      onStage = id;
      STAGES[id].start(ctx, probeSeg);
    },
    // Umbau im Vorlauf, für die Probe und für die Praktikanten: next gehört auf die Bühne, alles andere ins Lager
    openChange(next) {
      const old = change.onStage(s), total = RUBRICS.change.time;
      s.change = { n: -1, phase: 'on', old: old === next ? null : old, next, total, left: total, quick: 0, seen: false };
    },
    changing(dt) { if (s.change?.phase === 'on') { s.change.left = s.change.total; change.tick(ctx, dt, false); } curtain.tick(ctx, dt, false); },
    // Die Probe ist vorbei: Der Auftritt endet, aber Figuren, Kulissen, Kameras, Türen und Vorhang bleiben, wo sie sind
    closeStage() {
      const { lady } = s, cook = s.stage?.chef;
      if (s.stage) STAGES[onStage].end(ctx);
      Object.assign(s, before, { stage: null, line: null, change: null, news: [], master: null, mishaps: [], moanAt: 0, lostFor: 0, rundown: s.pre.rundown ?? s.rundown,
        lady: lady && sendOff(lady, s.t, lady.desk === undefined ? undefined : deskPath(lady.desk)), chef: cook ? sendOff(cook, s.t, CHEF_PATH) : null });
      carry.letGo(s);
      before = null; probeSeg = null; onStage = null;
    },
  };
  // Beim Wechsel der Rubrik räumt der alte Baustein auf und der neue legt los
  const runStage = (dt, frozen) => {
    const now = segment();
    if (now.n !== onSeg) { if (now.id !== 'guest') met.add(now.id); if (s.stage) STAGES[onStage].end(ctx); s.stage = null; onSeg = now.n; onStage = now.id === 'cooking' && !acting ? null : now.id; STAGES[onStage]?.start(ctx, now); }
    else if (s.stage) STAGES[onStage].tick(ctx, dt, frozen);
  };

  const step = {
    goat(m, dt) {
      const holder = s.players.find((p) => p.id === m.holder);
      if (!holder) m.holder = null;
      const target = holder ?? GOAT_SPOT, d = distance(m, target), stop = holder ? 1.1 : 0.05;
      if (d > stop + 0.01) {
        const move = Math.min(d - stop, (holder ? 4.2 : 1.7) * dt / 1000);
        m.x += (target.x - m.x) / d * move;
        m.z += (target.z - m.z) / d * move;
      } else if (!holder && !s.ad && (m.eaten += dt / (EAT_TIME * tune.time)) >= 1) return resolve(m, false); // in der Werbepause frisst sie nicht
      if (holder && distance(m, EXIT) < 1.5) resolve(m, true, holder);
    },
    fan(m, dt) { const by = fan.tick(ctx, m, dt); if (by) resolve(m, true, by); }, // an der braunen Tür, geführt von dem, der ihn im Griff hat
    sneeze(m) { if (s.live !== s.facing) resolve(m, true); },
    boss(m) {
      if (m.total - m.left < BOSS_GRACE) return;
      m.seen ??= Object.fromEntries(s.players.map((p) => [p.id, { x: p.x, z: p.z, low: p.low }]));
      const caught = s.players.find((p) => m.seen[p.id] && p.id !== s.seat && !bound(p.id)
        && (distance(p, m.seen[p.id]) > 0.35 || p.y > 0.05 || p.low !== m.seen[p.id].low));
      if (caught) resolve(m, false, caught);
    },
  };
  const timeout = {
    boss: (m) => resolve(m, true),
  };

  // Dauerbetrieb: Bild, Ton und Publikum brauchen ständig jemanden
  const daily = (dt) => {
    const sec = dt / 1000, visiting = s.stage?.kind === 'guest' && ['call', 'show'].includes(s.stage.phase), pace = tune.pace * (visiting ? 0.7 : 1 - 1.2 * s.players.filter((p) => contest.atDesk(s, p.id) || onMark(s) === p.id || standin.presenter(s) === p.id || outside.crew(s).includes(p.id)).length / s.players.length); // Hände fehlen
    // Er schaut nur in Kameras, die ihn zeigen, und wechselt sie nur am Tisch
    const ready = cameras.shooting(s, 'host'), away = s.host.at !== 'desk';
    if (!ready.includes(s.facing)) turnIn = Math.min(turnIn, 1500);
    if (!find('sneeze') && !s.host.moving && (turnIn -= dt) <= 0) {
      const others = ready.filter((i) => i !== s.facing);
      if (others.length && !(away && ready.includes(s.facing))) s.facing = pick(others);
      turnIn = (11_000 + random() * 5000) / pace;
    }
    // Im Interview reden Moderator und Gast abwechselnd, jeder so lang wie sein gesprochener Text
    const talk = TALK[(s.lady?.talk ?? s.talks) % TALK.length];
    if (!segment().guest || !s.lady || s.lady.from !== visit) { visit = s.lady?.from; s.speaker = standin.speaker(s) ?? s.stage?.speaker ?? 'host'; part = 0; speakIn = talk[0] * 1000 + 2600; } // der Jingle geht vor
    else if (find('blackout')?.phase === 'on') speakIn = talk[part] * 1000 + 600; // im Dunkeln stockt das Gespräch, danach setzt der Beitrag neu an
    else if ((speakIn -= dt) <= 0 && talk[part + 1] && !find('sneeze') && !find('curse')) { s.speaker = s.speaker === 'host' ? 'guest' : 'host'; speakIn = talk[++part] * 1000 + 600; }
    if ((driftIn -= dt) <= 0) { drift = (random() < 0.5 ? -1 : 1) * (0.05 + random() * 0.03) * pace; driftIn = 6000 + random() * 4000; }
    s.level = Math.max(-1, Math.min(1, s.level + drift * sec));
    s.mood = Math.max(0, s.mood - sec / 42 * pace);

    if (clip.offAir(s.stage)) { wrongFor = 0; s.trouble = { picture: false, sound: false, crowd: false }; if (s.rating > 0) s.rating += pull(s.rating, sec, !overtime.overdue(s).length); return; }
    const wanted = s.speaker === 'host' && ready.includes(s.facing) ? s.live === s.facing : cameras.shooting(s).includes(s.live);
    const was = wrongFor;
    wrongFor = wanted || find('sneeze') || standin.empty(s) || (s.speaker === 'host' && s.host.moving) ? 0 : wrongFor + dt;
    if (was > 0 && !wrongFor && cutBy) record.cut(cutBy, was); // richtiger Schnitt nach falschem Bild
    cutBy = null;
    s.trouble = { picture: wrongFor > (cameras.shooting(s).length ? 4500 : 8000), sound: Math.abs(s.level) > GREEN, crowd: s.mood < LOW_MOOD };
    const bad = Object.values(s.trouble).filter(Boolean).length;
    if (bad) score(-0.7 * bad * tune.bad * sec);
    if (s.rating > 0) s.rating += pull(s.rating, sec, !bad && !overtime.overdue(s).length); // Ruhe zieht zur Mitte, Störung nicht von unten
  };

  return {
    s,
    join(id, name, profile) {
      if (s.phase === 'running') return false;
      const p = addPlayer(s.players, id, name, { spawns: SPAWNS, fallbackName: 'Praktikant' });
      if (!p) return false;
      Object.assign(p, { shot: 0, boost: 0, posts: [] });
      if (profile !== undefined) Object.assign(p, cleanProfile(profile));
      assignPosts();
      rate();
      return true;
    },
    leave(id) {
      if (s.seat === id) s.seat = null;
      s.players = s.players.filter((p) => p.id !== id);
      assignPosts();
      rate();
    },
    setComplexity(n) { if (s.phase !== 'running' && Number.isInteger(n) && n >= 1) { wish = n; rate(); } },
    setDifficulty(level) { if (s.phase !== 'running' && Object.hasOwn(LEVELS, level)) s.difficulty = level; },
    setPlan(wish) { if (s.phase !== 'running') s.plan = plan = cleanPlan(wish, Object.keys(guest.ACTS)); },
    toLobby() {
      if (s.phase !== 'over') return;
      s.round++;
      assignPosts();
      s.newspaper = null;
      s.players.forEach((p) => Object.assign(p, { yaw: 0, pitch: 0, y: 0, low: false })); // fürs Gruppenbild
      s.phase = 'lobby';
    },
    spawn,
    start() {
      if (s.phase === 'running' || !s.players.length) return;
      if (s.phase === 'over') { s.round++; assignPosts(); }
      s.rundown = draw(s.players.length, s.difficulty, can, unknownRubrics(), s.players[0].level);
      ages = aged(ages, s.rundown);
      fresh();
      s.standins = standins && can('standin');
      met.clear();
      planProbes();
      record = createRecord();
      turnIn = 9000; drift = 0.05; driftIn = 8000; wrongFor = 0; cutBy = null;
      s.players.forEach((p) => Object.assign(p, { item: null, boost: 0, five: null, fiveAt: 0, pushAt: 0, y: 0, low: false, shot: 0 }));
      tune = tuning(s.players.length, s.difficulty, count(s.players[0].level));
      nextAt = 13_000; queueOf = lastType = null; applauded = false; onStage = onSeg = visit = null;
      if (s.standins) standin.plan(ctx);
      if (pre && (plan.pre || s.probes.length)) {
        preshow.begin(s); s.mood = 0.55; s.pre.queue = [...s.probes];
        if (!plan.pre) { // ohne Vorlauf: nur Proben, dann der Countdown. Der Moderator steht schon in der Studio
          Object.assign(s.pre, { at: CROWD_SEATED, left: 0, said: 4, clap: true });
          host.arrive(s.host, CROWD_SEATED);
        }
      }
      s.phase = 'running';
      s.newspaper = null;
    },
    move(id, message) {
      const p = s.players.find((q) => q.id === id);
      applyPose(p, message, { locked: s.seat === id || bound(id) });
    },
    tick(dt) {
      if (s.phase !== 'running') return;
      doors.tick(s);
      if (s.pre) { // Üben ist erlaubt, zählt aber nicht
        s.rating = 50;
        cameras.tick(s, dt);
        if (!preshow.tick(ctx, dt)) return;
        const rundown = s.pre.rundown ?? s.rundown; // die echte Sendung, auch wenn zuletzt eine Probe lief
        Object.assign(s, { pre: null, t: 0, news: [], rundown, host: host.freshHost(), lady: null, chef: null, stage: null, change: null, handed: null, level: 0, mood: 0.8, curtain: { ...curtain.freshCurtain(), open: s.curtain.open }, coffeeAt: 0, laughAt: 0, laughed: -LAUGH_FULL, wittyAt: 0, danceAt: 0 });
        s.players.forEach((p) => Object.assign(p, { item: null, boost: 0, five: null, fiveAt: 0, pushAt: 0 }));
        record = createRecord(); // die Probe hat nichts in die Statistik geschrieben
      }
      s.t += dt;
      punch.tick(s);
      const brk = !!s.ad; // die letzte Sekunde der Pause bleibt Pause, auch wenn sie jetzt endet
      // Erst die Pause: Ihr Ende sieht die Uhren so, wie sie am Ende des letzten Ticks standen. Danach das Einfrieren
      if (brk) { adbreak.tick(ctx, dt); adbreak.freeze(s, dt); nextAt += dt; }
      const applauseAt = showTime(s.rundown) - 15_000;
      // Der Chef hält alles andere an, damit niemand für zwei Dinge gleichzeitig bestraft wird
      const frozen = !!active('boss');
      change.tick(ctx, dt, frozen); // vor der Rubrik: Ist er fertig, geht es sofort weiter
      curtain.tick(ctx, dt, frozen);
      runStage(dt, frozen);
      if (s.stage?.kind === 'guest' && s.stage.phase === 'show') { met.add('guest'); met.add('act:' + s.stage.act); }
      if (!frozen) { if (s.standins) standin.tick(ctx, dt); host.tick(ctx, dt); cameras.tick(s, dt); if (!brk) { daily(dt); overtime.tick(ctx, dt); flow.tick(ctx, dt); } }
      else if (flow.holds(s)) moveEnd(s, segment().n, dt); // eingefroren, aber die wartende Rubrik darf nicht ablaufen
      if (!frozen && !brk && spots && can('spot')) spot.tick(ctx, dt, showTime(s.rundown));
      for (const m of [...s.mishaps]) {
        if (frozen && m.type !== 'boss') continue;
        m.left -= dt;
        if (m.phase === 'warn') {
          if (m.left <= 0) { m.phase = 'on'; m.left = m.total = m.novel ? timeOf(m.type) * 2 : timeOf(m.type); }
          continue;
        }
        step[m.type]?.(m, dt);
        if (s.mishaps.includes(m) && m.left <= 0 && !MISHAPS[m.type].lasts) (timeout[m.type] ?? ((x) => resolve(x, false)))(m);
      }
      if (events && !find('boss') && !brk) { // wartet, bis der Chef weg ist
        if (!applauded && s.t >= applauseAt && segment().id === 'finale' && !(s.novel.includes('applause') && s.mishaps.length)) { applauded = true; spawn('applause'); }
        if (s.t >= nextAt && s.t < applauseAt - 6000) {
          const type = s.mishaps.length < tune.atOnce && !s.mishaps.some((m) => m.novel) ? nextType() : null;
          if (type) { spawn(type); lastType = type; }
          nextAt = s.t + (type ? tune.every * (0.85 + random() * 0.3) : 1500);
        }
      }
      if (!frozen && !brk) for (const item of punch.clutter(s, dt)) { score(CLUTTER * tune.bad); say('Der Tisch des Moderators sieht aus wie ein Flohmarkt.', false, 'clutter', null, item); }
      record.watch(s, dt, !frozen && !brk && !clip.offAir(s.stage));
      if (s.rating <= 0 || s.t >= showTime(s.rundown)) end();
    },
    act(id, what, value) {
      const p = s.players.find((q) => q.id === id);
      if (!p || typeof what !== 'string') return;
      const boss = active('boss'), watched = boss && boss.total - boss.left >= BOSS_GRACE;
      if (what === 'voice') { if (Number.isInteger(value) && VOICES[value]) p.voice = value; return; }
      if (what === 'profile') { if (s.phase !== 'running' && p.level) { Object.assign(p, cleanProfile(value)); rate(); } return; }
      const seated = s.seat === id;
      if (seated && !['emote', 'board', 'stand', 'give', 'five', 'clap'].includes(what)) return;
      const fixed = bound(id);
      if (fixed && !['emote', 'board', 'five', 'clap'].includes(what)) { // im Sessel und am Pult gibt es nur den eigenen Auftritt
        const [, name, n] = what.match(/^([a-z]+)(\d?)$/) ?? [];
        if (name && !boss) STAGES[onStage]?.act(ctx, p, name, n === '' ? NaN : Number(n), value);
        if (s.rating <= 0) end();
        return;
      }
      if (what === 'emote') {
        const emote = Number.isInteger(value) && EMOTES[value];
        if (!emote) return;
        soc.emit(emote.id, p);
        if (s.phase !== 'running') return;
        if (s.pre) {
          if (s.pre.probe) { if (emote.id === 'thumbs') rehearsal.vote(ctx, p); STAGES[onStage]?.emoted?.(ctx, p, value); return; }
          return preshow.emoted(s, p, emote.id);
        }
        if (adbreak.emoted(ctx, p, emote.id)) { if (s.rating <= 0) end(); return; }
        if (!boss) STAGES[onStage]?.emoted?.(ctx, p, value);
        if (!watched) { spot.emoted(ctx, p, value); standin.emoted(ctx, p, value); }
        if (watched) { if (!seated && !fixed) resolve(boss, false, p); }
        else if (emote.id === 'dance' && s.t >= s.danceAt && distance(p, s.host) < 4.5) { s.mood = Math.min(1, s.mood + 0.25); s.danceAt = s.t + 12_000; say('tanzt auf der Bühne. Das Publikum ist wieder wach.', true, 'dance', p.name); }
        if (s.rating <= 0) end();
        return;
      }
      if (what === 'board') {
        // Jeder höchstens alle anderthalb Sekunden. Die Uhr steht in der Lobby, deshalb zählt hier die echte (steckt in createSocial)
        if (!soc.board(p, value)) return;
        if (s.phase === 'running' && watched && !seated && !fixed) resolve(boss, false, p);
        if (s.phase === 'running' && s.rating <= 0) end();
        return;
      }
      if (s.phase !== 'running') return;
      if (what === 'adbreak') { adbreak.act(ctx, p, what); return; }
      if (what === 'stand') { if (seated) { s.seat = null; Object.assign(p, SEAT_OUT); } return; }
      if (what === 'sit') {
        if (s.seat || distance(p, SEAT) > 2.4 || find('goat')?.holder === id) return;
        if (watched) { resolve(boss, false, p); if (s.rating <= 0) end(); return; }
        s.seat = id;
        return void Object.assign(p, SEAT);
      }
      if (['give', 'five', 'push'].includes(what)) {
        if (!boss) soc.together(p, what, value);
        return;
      }
      const [, name, n] = what.match(/^([a-z]+)(\d?)$/) ?? [];
      const i = Number(n);
      if (name && !boss && cameras.act(s, p, name, n === '' ? NaN : i, value)) return;
      if (name && !boss && standin.act(ctx, p, name)) return;
      if (name && (change.act(ctx, p, name, value) || curtain.act(ctx, p, name) || doors.act(ctx, p, name))) return;
      if (name && !boss && !cameras.opOf(s, id) && !change.heldBy(s, id) && carry.act(ctx, p, name, i)) return;
      if (s.stage && name && STAGES[onStage].act(ctx, p, name, i, value)) { if (s.rating <= 0) end(); return; }
      if (name === 'cut' && (s.cams[i] || (i === cameras.FIELD && s.stage?.kind === 'outside'))) {
        s.live = i; cutBy = id;
        const m = find('sneeze');
        if (m && i !== s.facing) resolve(m, true, p); // die Luft ist rein, jetzt muss es raus
      }
      if (name === 'quieter') s.level = Math.max(-1, s.level - 0.25);
      if (name === 'louder') s.level = Math.min(1, s.level + 0.25);
      if (name === 'lever') s.mood = 1;
      if (name === 'beep') {
        const m = active('curse');
        if (m) resolve(m, value >= m.start && value <= m.start + m.width, p);
        else if (!find('curse')) { score(-1); say('piept grundlos dazwischen.', false, 'silly', p.name); }
      }
      if (name === 'cam' && s.cams[i]) {
        const m = s.mishaps.find((x) => x.type === 'camera' && x.cam === i);
        if (!m && !cameraOk(i)) { score(3); say('hat die Kamera wieder flottgemacht.', true, 'fixed', p.name); }
        Object.assign(s.cams[i], { broken: false, dirty: false });
        if (m) resolve(m, true, p);
      }
      if (name === 'goat') { const m = active('goat'); if (m && !m.holder && distance(p, m) < 3.5) m.holder = id; }
      if (name === 'host') {
        const m = active('prop');
        if (m && p.item === m.want) { const item = p.item; p.item = null; resolve(m, true, p); punch.hand(s, item); }
        else if (m && PROPS.some((x) => x.id === p.item)) { p.item = null; score(-3); say('bringt das Falsche. Der Moderator tut so, als wäre es ein Witz.', false, 'silly', p.name, 'wrongProp'); }
      }
      if (name === 'fuse' && i < 2) {
        const m = active('blackout');
        if (m) {
          m.fuses = { ...m.fuses, [i]: s.t };
          const window = s.players.length === 1 ? 15_000 : FUSE_WINDOW;
          if ([0, 1].every((k) => s.t - (m.fuses[k] ?? -Infinity) <= window)) resolve(m, true, p);
        }
      }
      if (name === 'fan') { const m = active('fan'); if (m && (fan.leads(m, id) || distance(p, m) < fan.REACH)) fan.grab(ctx, m, p, value); } // packen oder den Ring treffen, gelöst wird er erst an der Tür
      if (name === 'coffee' && clock(s) >= s.coffeeAt) { p.boost = clock(s) + 14_000; s.coffeeAt = clock(s) + 22_000; }
      if (name === 'laugh' && clock(s) >= s.laughAt) { // value misst der Rechner des Spielers: 1 genau nach der Pointe, -1 mitten im Satz
        const now = clock(s);
        s.mood = Math.min(1, s.mood + 0.35 * Math.min(1, (now - s.laughed) / LAUGH_FULL)); // wer ständig drückt, weckt kaum jemanden
        s.laughs++; s.laughed = now; s.laughAt = now + LAUGH_GAP;
        if (!s.pre && value === 1) record.laugh(id);
        if (!s.pre && value === 1 && now >= s.wittyAt) { s.wittyAt = now + WITTY_GAP; score(2); ctx.credit(id); say('setzt den Lacher genau auf die Pointe.', true, 'laugh', p.name); }
        if (!s.pre && value === -1) { score(-1); say('spielt den Lacher mitten in den Satz.', false, 'silly', p.name); }
      }
      if (name === 'fire') { const m = active('fire'); if (m && p.item === 'extinguisher') resolve(m, true, p); }
      if (name === 'cable') { const m = active('parcel'); if (m && COLORS[i]) resolve(m, COLORS[i] === m.answer, p); }
      if (name === 'clap') {
        const m = active('applause');
        if (!m) return;
        m.claps = { ...m.claps, [id]: s.t };
        if (s.players.every((q) => s.t - (m.claps[q.id] ?? -Infinity) <= CLAP_WINDOW)) resolve(m, true);
      }
      if (s.rating <= 0) end();
    },
    view() {
      return { ...s };
    },
    record() { return record.data(s); },
  };
}
