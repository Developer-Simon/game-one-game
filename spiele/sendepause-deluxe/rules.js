// Reine Spielregeln: kein Netzwerk, kein 3D. Läuft nur beim Host.
import { TALK } from './speech/talk.js';
import { ANYTIME, APPLAUSE_AT, COLORS, CURSES, LEVELS, MISHAPS, PROPS, SEGMENTS, SHOW, SYMBOLS, tuning } from './mishaps.js';
import { EMOTES, VOICES } from './emotes.js';
import { CAMS, distance, EXIT, FAN_PATH, GOAT_SPOT, HOST, PARCEL_SPOTS, roomOf, SPAWNS } from './layout.js';

export const MAX_PLAYERS = 8;
export const GREEN = 0.4;          // Tonpegel zwischen -GREEN und +GREEN ist gut
export const LOW_MOOD = 0.25;
export const BOSS_GRACE = 1200;
const POSTS = ['control', 'booth', 'crowd'];
const GOOD = 7, BAD = -12, CLAP_WINDOW = 1500, FUSE_WINDOW = 2500, EAT_TIME = 13_000;
const REACH = 2.6, FIVE_WINDOW = 3000;
const PLAYER_COLORS = ['#ff5a7a', '#36c5f0', '#ffd23f', '#5dd879', '#b388ff', '#ff9f45', '#f4f4f6', '#3ddbc0'];

// events: false schaltet die zufälligen Pannen ab (für Tests)
export function createGame(random = Math.random, { events = true } = {}) {
  const pick = (l) => l[Math.floor(random() * l.length)];
  const shuffle = (l) => l.map((x) => [random(), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
  const s = { phase: 'lobby', players: [], round: 0, newspaper: null, difficulty: 'normal', social: [] };
  let speakIn = 0, part = 0, failures, points, counter = 0, turnIn, drift, driftIn, wrongFor;
  let tune = tuning(1, 'normal'), nextAt, queue, queueOf, lastType, applauded;

  const fresh = () => Object.assign(s, {
    t: 0, rating: 50, news: [], mishaps: [], facing: 1, live: 1, level: 0, mood: 0.8,
    cams: CAMS.map(() => ({ broken: false, dirty: false, aim: 'host' })), speaker: 'host', trouble: { picture: false, sound: false, crowd: false },
    coffeeAt: 0, laughAt: 0, laughs: 0, danceAt: 0,
  });
  fresh();

  const assignPosts = () => {
    const n = s.players.length;
    s.players.forEach((p) => { p.posts = []; });
    for (let i = 0; n && i < Math.max(n, 3); i++) s.players[i % n].posts.push(POSTS[(i + s.round) % 3]);
  };
  const say = (text, good, type, name, item) => { s.news = [{ id: ++counter, text: name ? `${name} ${text}` : text, good, type, item }, ...s.news].slice(0, 5); };
  const score = (n) => { s.rating = Math.max(0, Math.min(100, s.rating + n)); };
  const find = (type) => s.mishaps.find((m) => m.type === type);
  const active = (type) => { const m = find(type); return m?.phase === 'on' ? m : undefined; };
  // Was Spieler miteinander machen: Emotes, High five, Schubsen, Weitergeben. Bewegung und Ton entstehen bei jedem selbst.
  const social = (type, from, to, more) => { s.social = [...s.social, { id: ++counter, type, from: from.id, to: to?.id, ...more }].slice(-10); };
  const together = {
    give(p, mate) { if (p.item && !mate.item) { mate.item = p.item; p.item = null; social('give', p, mate, { item: mate.item }); } },
    five(p, mate) {
      if (mate.five?.to !== p.id || s.t - mate.five.t > FIVE_WINDOW) { p.five = { to: mate.id, t: s.t }; return social('offer', p, mate); }
      p.five = mate.five = null;
      for (const q of [p, mate]) if (s.t >= q.fiveAt) { q.fiveAt = s.t + 20_000; q.boost = Math.max(q.boost, s.t + 8000); }
      social('five', p, mate);
    },
    push(p, mate) {
      if (s.t < p.pushAt) return;
      p.pushAt = s.t + 1500;
      const d = distance(p, mate) || 1;
      social('push', p, mate, { dx: (mate.x - p.x) / d, dz: (mate.z - p.z) / d });
    },
  };
  const cameraOk = (i) => !s.cams[i].broken && !s.cams[i].dirty;

  const timeOf = (type) => Math.round(MISHAPS[type].time * (MISHAPS[type].fixed ? 1 : type === 'curse' ? Math.max(0.85, Math.min(1.15, tune.time)) : tune.time));
  // Erst die Pannen, die zum Teil der Sendung passen, danach allgemeine
  const nextType = () => {
    const segment = SEGMENTS.find((g) => s.t < g.until);
    if (queueOf !== segment) { queueOf = segment; queue = shuffle(segment.pool); }
    if (!queue.length) queue = shuffle(ANYTIME);
    const i = queue.findIndex((t) => t !== lastType && !find(t));
    return i < 0 ? null : queue.splice(i, 1)[0];
  };

  const spawn = (type) => {
    if (find(type)) return;
    const def = MISHAPS[type];
    const m = { id: ++counter, type, phase: def.warn ? 'warn' : 'on', left: def.warn || timeOf(type) };
    m.total = m.left;
    if (type === 'goat') Object.assign(m, { x: EXIT.x + 1.5, z: EXIT.z, eaten: 0, holder: null });
    if (type === 'curse') Object.assign(m, { sentence: pick(CURSES), start: 0.42 + random() * 0.38, width: 0.13 });
    if (type === 'parcel') {
      const colors = shuffle(COLORS), i = Math.floor(random() * SYMBOLS.length);
      Object.assign(m, { spot: Math.floor(random() * PARCEL_SPOTS.length), symbol: SYMBOLS[i], colors, answer: colors[i] });
    }
    if (type === 'fan') Object.assign(m, { x: EXIT.x, z: EXIT.z, next: 0, dir: 1, turned: 0 });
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

  const end = () => {
    const best = s.players.filter((p) => points[p.id]).sort((a, b) => points[b.id] - points[a.id])[0];
    const rating = Math.round(s.rating);
    s.newspaper = {
      rating,
      title: rating <= 0 ? 'SENDEPAUSE! Sendung mitten im Satz abgesetzt'
        : rating >= 80 ? 'Fernsehwunder: Lokalsender sendet fehlerarm'
        : rating >= 45 ? 'Es gab eine Sendung. Sie ging vorbei.'
        : 'Zuschauer schalten freiwillig Werbung ein',
      moments: [...new Set(failures)].slice(0, 3),
      praise: best ? `Lichtblick des Abends: ${best.name}, ${points[best.id]}-mal Schlimmeres verhindert.` : null,
    };
    s.players.forEach((p) => { p.item = null; });
    s.mishaps = [];
    s.phase = 'over';
  };

  const resolve = (m, good, player) => {
    const def = MISHAPS[m.type];
    s.mishaps = s.mishaps.filter((x) => x !== m);
    score(good ? GOOD : BAD * tune.bad);
    if (good && player) points[player.id] = (points[player.id] ?? 0) + 1;
    if (!good) failures.push(def.review);
    say(good ? def.good : def.bad, good, m.type, m.type === 'boss' && !good ? player?.name : null, m.want);
    if (m.type === 'fire') s.players.forEach((p) => { if (p.item === 'extinguisher') p.item = null; });
    if (m.type === 'prop') s.players.forEach((p) => { if (p.item !== 'extinguisher') p.item = null; });
    if (m.type === 'sneeze' && !good) s.cams[s.live].dirty = true;
    if (m.type === 'goat' && !good && s.rating > 0) spawn('camera');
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
      } else if (!holder && (m.eaten += dt / (EAT_TIME * tune.time)) >= 1) return resolve(m, false);
      if (holder && distance(m, EXIT) < 1.5) resolve(m, true, holder);
    },
    // Der Fan rennt im Kreis und dreht um, wenn ihm jemand den Weg abschneidet
    fan(m, dt) {
      const goal = FAN_PATH[m.next], d = distance(m, goal), move = 3.7 * dt / 1000;
      const dx = (goal.x - m.x) / (d || 1), dz = (goal.z - m.z) / (d || 1);
      m.turned -= dt;
      if (m.turned <= 0 && s.players.some((p) => distance(p, m) < 1.9 && (p.x - m.x) * dx + (p.z - m.z) * dz > 0.6)) {
        m.dir *= -1;
        m.turned = 1100;
        m.next = (m.next + m.dir + FAN_PATH.length) % FAN_PATH.length;
        return;
      }
      if (d <= move) m.next = (m.next + m.dir + FAN_PATH.length) % FAN_PATH.length;
      else { m.x += dx * move; m.z += dz * move; }
    },
    sneeze(m) { if (s.live !== s.facing) resolve(m, true); },
    boss(m) {
      if (m.total - m.left < BOSS_GRACE) return;
      m.seen ??= Object.fromEntries(s.players.map((p) => [p.id, { x: p.x, z: p.z }]));
      const caught = s.players.find((p) => m.seen[p.id] && distance(p, m.seen[p.id]) > 0.35);
      if (caught) resolve(m, false, caught);
    },
  };
  const timeout = {
    boss: (m) => resolve(m, true),
  };

  // Dauerbetrieb: Bild, Ton und Publikum brauchen ständig jemanden
  const daily = (dt) => {
    const sec = dt / 1000, { pace } = tune;
    if (!find('sneeze') && (turnIn -= dt) <= 0) {
      const others = [0, 1, 2].filter((i) => i !== s.facing && s.cams[i].aim === 'host');
      if (others.length) s.facing = pick(others); // er schaut nur in Kameras, die auf ihn zeigen
      turnIn = (11_000 + random() * 5000) / pace;
    }
    // Im Interview reden Moderator und Gast abwechselnd, jeder so lang wie sein gesprochener Text
    const talk = TALK[s.round % TALK.length];
    if (!SEGMENTS.find((g) => s.t < g.until)?.guest) { s.speaker = 'host'; part = 0; speakIn = talk[0] * 1000 + 2600; } // der Jingle geht vor
    else if ((speakIn -= dt) <= 0 && talk[part + 1] && !find('sneeze') && !find('curse')) { s.speaker = s.speaker === 'host' ? 'guest' : 'host'; speakIn = talk[++part] * 1000 + 600; }
    if ((driftIn -= dt) <= 0) { drift = (random() < 0.5 ? -1 : 1) * (0.05 + random() * 0.03) * pace; driftIn = 6000 + random() * 4000; }
    s.level = Math.max(-1, Math.min(1, s.level + drift * sec));
    s.mood = Math.max(0, s.mood - sec / 42 * pace);

    const shows = (i, who) => cameraOk(i) && s.cams[i].aim === who;
    const wanted = s.speaker === 'host' && shows(s.facing, 'host') ? s.live === s.facing : shows(s.live, s.speaker);
    wrongFor = wanted || find('sneeze') ? 0 : wrongFor + dt;
    s.trouble = { picture: wrongFor > 4500, sound: Math.abs(s.level) > GREEN, crowd: s.mood < LOW_MOOD };
    const bad = Object.values(s.trouble).filter(Boolean).length;
    score((bad ? -0.7 * bad * tune.bad : 0.25) * sec);
  };

  return {
    s,
    join(id, name) {
      if (s.phase === 'running' || s.players.length >= MAX_PLAYERS || s.players.some((p) => p.id === id)) return false;
      const color = PLAYER_COLORS.find((c) => !s.players.some((p) => p.color === c));
      const [x, z] = SPAWNS[PLAYER_COLORS.indexOf(color)];
      const voice = Math.max(0, VOICES.findIndex((_, i) => !s.players.some((p) => p.voice === i)));
      s.players.push({ id, voice, name: String(name ?? '').trim().slice(0, 20) || 'Praktikant', color, x, z, yaw: 0, item: null, boost: 0, five: null, fiveAt: 0, pushAt: 0, posts: [] });
      assignPosts();
      return true;
    },
    leave(id) {
      s.players = s.players.filter((p) => p.id !== id);
      assignPosts();
    },
    setDifficulty(level) { if (s.phase !== 'running' && Object.hasOwn(LEVELS, level)) s.difficulty = level; },
    spawn,
    start() {
      if (s.phase === 'running' || !s.players.length) return;
      if (s.phase === 'over') { s.round++; assignPosts(); }
      fresh();
      failures = []; points = {}; turnIn = 9000; drift = 0.05; driftIn = 8000; wrongFor = 0;
      s.players.forEach((p) => Object.assign(p, { item: null, boost: 0, five: null, fiveAt: 0, pushAt: 0 }));
      tune = tuning(s.players.length, s.difficulty);
      nextAt = 13_000; queueOf = lastType = null; applauded = false;
      s.phase = 'running';
      s.newspaper = null;
    },
    move(id, { x, z, yaw } = {}) {
      const p = s.players.find((q) => q.id === id);
      if (p && [x, z, yaw].every(Number.isFinite)) Object.assign(p, { x, z, yaw });
    },
    tick(dt) {
      if (s.phase !== 'running') return;
      s.t += dt;
      // Der Chef hält alles andere an, damit niemand für zwei Dinge gleichzeitig bestraft wird
      const frozen = !!active('boss');
      if (!frozen) daily(dt);
      for (const m of [...s.mishaps]) {
        if (frozen && m.type !== 'boss') continue;
        m.left -= dt;
        if (m.phase === 'warn') {
          if (m.left <= 0) { m.phase = 'on'; m.left = m.total = timeOf(m.type); }
          continue;
        }
        step[m.type]?.(m, dt);
        if (s.mishaps.includes(m) && m.left <= 0) (timeout[m.type] ?? ((x) => resolve(x, false)))(m);
      }
      if (events && !find('boss')) { // wartet, bis der Chef weg ist
        if (!applauded && s.t >= APPLAUSE_AT) { applauded = true; spawn('applause'); }
        if (s.t >= nextAt && s.t < APPLAUSE_AT - 6000) {
          const type = s.mishaps.length < tune.atOnce ? nextType() : null;
          if (type) { spawn(type); lastType = type; }
          nextAt = s.t + (type ? tune.every * (0.85 + random() * 0.3) : 1500);
        }
      }
      if (s.rating <= 0 || s.t >= SHOW) end();
    },
    act(id, what, value) {
      const p = s.players.find((q) => q.id === id);
      if (!p || typeof what !== 'string') return;
      const boss = active('boss'), watched = boss && boss.total - boss.left >= BOSS_GRACE;
      if (what === 'voice') { if (Number.isInteger(value) && VOICES[value]) p.voice = value; return; }
      if (what === 'emote') {
        const emote = Number.isInteger(value) && EMOTES[value];
        if (!emote) return;
        social(emote.id, p);
        if (s.phase !== 'running') return;
        if (watched) resolve(boss, false, p);
        else if (emote.id === 'dance' && s.t >= s.danceAt && distance(p, HOST) < 4.5) { s.mood = Math.min(1, s.mood + 0.25); s.danceAt = s.t + 12_000; say('tanzt auf der Bühne. Das Publikum ist wieder wach.', true, 'dance', p.name); }
        if (s.rating <= 0) end();
        return;
      }
      if (s.phase !== 'running') return;
      if (Object.hasOwn(together, what)) {
        const mate = s.players.find((q) => q.id === value && q !== p);
        if (mate && !boss && distance(p, mate) < REACH && roomOf(p.x, p.z) === roomOf(mate.x, mate.z)) together[what](p, mate);
        return;
      }
      const [, name, n] = what.match(/^([a-z]+)(\d?)$/) ?? [];
      const i = Number(n);
      if (name === 'cut' && s.cams[i]) {
        s.live = i;
        const m = find('sneeze');
        if (m && i !== s.facing) resolve(m, true, p); // die Luft ist rein, jetzt muss es raus
      }
      if (name === 'aim' && s.cams[i]) {
        s.cams[i].aim = s.cams[i].aim === 'host' ? 'guest' : 'host';
        if (s.facing === i) turnIn = Math.min(turnIn, 1500);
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
      if (name === 'extinguisher' && active('fire') && !s.players.some((q) => q.item === 'extinguisher')) p.item = 'extinguisher';
      if (name === 'prop' && PROPS[i] && active('prop') && !s.players.some((q) => q.item === PROPS[i].id)) p.item = PROPS[i].id;
      if (name === 'host') {
        const m = active('prop');
        if (m && p.item === m.want) resolve(m, true, p);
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
      if (name === 'fan') { const m = active('fan'); if (m && distance(p, m) < 2.8) resolve(m, true, p); }
      if (name === 'coffee' && s.t >= s.coffeeAt) { p.boost = s.t + 14_000; s.coffeeAt = s.t + 22_000; }
      if (name === 'laugh' && s.t >= s.laughAt) { s.mood = Math.min(1, s.mood + 0.35); s.laughs++; s.laughAt = s.t + 20_000; }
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
  };
}
