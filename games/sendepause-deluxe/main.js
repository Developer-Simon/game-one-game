import * as THREE from 'three';
import { createGame } from './rules.js';
import { CURSES, LEVELS, MISHAPS, PROPS, tuning } from './mishaps.js';
import { allowed, COUNT, minutes, PLAN, RUBRICS, segmentAt, showTime } from './rundown.js';
import * as L from './layout.js';
import { EMOTES, VOICES } from '../../core/gestures/emotes.js';
import { createRoom, joinRoom } from '../../core/net.js';
import { createWorld } from './world.js';
import { CLIPS, offAir, RUN } from './clip.js';
import * as guestShow from './guest.js';
import * as change from './change.js';
import * as curtain from './curtain.js';
import * as doors from './doors.js';
import { wishIndex } from './juggle.js';
import * as weather from './weather.js';
import * as contest from './contest.js';
import { card as spotCard, CAUGHT } from './spot.js';
import { loadAll, onProgress } from './loading.js';
import { CLIP } from './music.js';
import { aimMouth, beat, bleep, getMemeVolume, getMusic, getVolume, hush, hushMemes, playMeme, setMemeVolume, lineOf, listen, loadSounds, LOBBY, play, rewind, say, setMusic, setMusicVolume, setRush, setVolume, shout, unlock } from './sounds.js';
import { createRig } from './rig.js';
import * as cameras from './cameras.js';
import * as cooking from './cooking.js';
import * as shopping from './shopping.js';
import { card as actorCard, onMark } from './actor.js';
import * as standin from './standin.js';
import * as outside from './outside.js';
import * as sandbox from './sandbox.js';
import * as preshow from './preshow.js';
import { createSoundboard } from './boardui.js';
import { BOARD } from '../../core/soundboard/board.js';
import { backup, backupCues, memes, mouthOf } from './memes.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
const POSTS = {
  control: ['Regie', 'Im Regieraum (links hinten): Schalte immer auf die Kamera, in die der Moderator schaut.'],
  booth: ['Ton', 'In der Tonkabine (links vorn): Halte den Pegel im grünen Bereich und piepe Flüche weg.'],
  crowd: ['Publikum', 'Im Studio: Zieh am roten Hebel, bevor das Publikum einschläft.'],
};
const STEP = 1000 / 12; // so oft gehen Positionen und Spielstand übers Netz
const ROOM_PREFIX = 'sendepause-';
const query = new URLSearchParams(location.search), debug = query.has('debug'), onLocalhost = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/.test(location.hostname), testing = onLocalhost && query.has('sandbox'); // den Testraum gibt es nur auf dem eigenen Rechner

// ---------- Ladebildschirm ----------
let broken = false;
const opened = new Promise((open) => {
  onProgress(({ value, text, done }) => {
    $('loadBar').style.transform = `scaleX(${value})`;
    $('loadState').setAttribute('aria-valuenow', Math.round(value * 100));
    if (text && !broken) $('loadText').textContent = text;
    if (done) open();
  });
  $('skip').onclick = open;
});
const offerSkip = setTimeout(() => { $('skip').hidden = false; }, 12_000); // bei langsamer Leitung: der Rest lädt im Hintergrund weiter
const breathe = () => new Promise((r) => setTimeout(r, 40)); // lässt den Browser zwischendurch zeichnen

loadSounds();
await breathe();
let world;
try { world = createWorld($('view')); } catch (e) {
  $('loadText').textContent = 'Das Studio lässt sich nicht aufbauen. Das Spiel braucht einen aktuellen Browser mit WebGL.';
  broken = true;
  clearTimeout(offerSkip);
  $('skip').hidden = true;
  throw e;
}
const room = location.hash.slice(1);
let isHost = false, guest = null, view = null, receivedAt = 0, myId = null;
let chooseLevel = () => {}, choosePlan = () => {}, sendAct = () => {}, sendMove = () => {};
const soundboard = createSoundboard({
  send: (id) => (id.startsWith('emote:') ? emote(Number(id.slice(6))) : sendAct('board', id)),
  preview: async (id) => { unlock(); const buffer = memes.get(id) ?? await backup(id, view?.players.find((p) => p.id === myId)?.voice ?? (Number(localStorage.getItem('voice')) || 0)); if (buffer) playMeme('preview', buffer, null); },
  volume: getMemeVolume, setVolume: setMemeVolume,
});
const me = { x: 5, z: 2, yaw: 0, pitch: 0, speed: 0, stride: 0, lobby: true, id: null, curse: null, y: 0, vy: 0, low: false, eye: 1.62, place: null };
const keys = new Set();
let locked = false;

// ---------- Beitreten ----------
const setMessage = (text) => { $('message').textContent = text; };
$('name').value = localStorage.getItem('name') ?? '';
$('go').textContent = testing ? 'Testraum öffnen' : room ? 'Der Crew beitreten' : 'Raum erstellen';
$('toSandbox').hidden = testing || !onLocalhost;
$('startForm').onsubmit = (ev) => {
  ev.preventDefault();
  const name = $('name').value.trim();
  if (!name) return;
  localStorage.setItem('name', name);
  $('go').disabled = true;
  unlock();
  setMessage('Verbinde …');
  if (guest) guest.send({ t: 'join', name });
  else if (room && !testing) joinGame(name);
  else hostGame(name);
};
const ERRORS = {
  'peer-unavailable': 'Diesen Raum gibt es nicht (mehr).',
  'no-connection': 'Keine Direktverbindung zum Host möglich. Lasst mal jemand anderen hosten.',
};
const onError = (type) => {
  guest = null;
  setMessage(ERRORS[type] ?? `Verbindungsproblem (${type}). Versuch es noch mal.`);
  $('go').disabled = false;
};

function hostGame(name) {
  isHost = true;
  if (testing) return testRoom(name);
  const game = createGame(Math.random, { pre: true });
  game.join('host', name);
  const broadcast = () => {
    const v = game.view();
    for (const p of game.s.players) if (p.id === 'host') receive(v, 'host'); else net.send(p.id, { t: 'view', v, id: p.id });
  };
  const net = createRoom(ROOM_PREFIX, {
    onReady: (code) => { $('link').value = `${location.href.split('#')[0]}#${code}`; setMessage(''); broadcast(); },
    onMessage: (id, m) => {
      if (m?.t === 'move') return game.move(id, m);
      if (m?.t === 'join' && !game.join(id, m.name)) net.send(id, { t: 'full' });
      if (m?.t === 'act') game.act(id, m.what, m.value);
      broadcast();
    },
    onLeave: (id) => { game.leave(id); broadcast(); },
    onError,
  });
  sendAct = (what, value) => { game.act('host', what, value); broadcast(); };
  sendMove = (m) => game.move('host', m);
  game.setDifficulty(localStorage.getItem('difficulty'));
  chooseLevel = (level) => { game.setDifficulty(level); localStorage.setItem('difficulty', level); broadcast(); };
  $('start').onclick = $('again').onclick = () => { game.start(); broadcast(); lock(); };
  try { game.setPlan(JSON.parse(localStorage.getItem('plan'))); } catch { /* unlesbar, dann eben alles zufällig */ }
  choosePlan = (plan) => { game.setPlan(plan); localStorage.setItem('plan', JSON.stringify(game.s.plan)); broadcast(); };
  // Takt aus einem Worker, damit er auch läuft, wenn der Tab im Hintergrund ist
  const clock = new Worker(URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${STEP / 2})`])));
  let last = performance.now(), n = 0;
  clock.onmessage = () => {
    const now = performance.now(), wasRunning = game.s.phase === 'running';
    game.tick(Math.min(250, now - last));
    last = now;
    if (wasRunning && (++n % 2 === 0 || game.s.phase !== 'running')) broadcast();
    net.dropStale();
  };
  addEventListener('beforeunload', (e) => { if (game.s.players.length > 1) e.preventDefault(); });
  if (debug) window.game = game;
}

// Testraum: allein, ohne Netz. Man spielt jeden aus der Crew selbst und wechselt mit Tab
let switchRole = () => {};
function testRoom(name) {
  const game = createGame(Math.random, { events: false, standins: true });
  const crew = Math.max(1, Math.min(8, Math.round(Number(query.get('sandbox'))) || 4)), calm = $('calm');
  let who = sandbox.ME;
  game.join(who, name);
  for (const mate of sandbox.MATES.slice(0, crew - 1)) game.join(mate, mate);
  game.setDifficulty('normal');
  const broadcast = () => receive(game.view(), who);
  sendAct = (what, value) => { game.act(who, what, value); sandbox.together(game, what); broadcast(); };
  sendMove = (m) => game.move(who, m);
  const enter = (id) => {
    const p = game.s.players.find((q) => q.id === id);
    who = id;
    Object.assign(me, { x: p.x, z: p.z, yaw: p.yaw, pitch: p.pitch ?? 0, y: 0, vy: 0, low: false });
    // Wer schon sitzt oder am Pult steht, bleibt dort
    me.place = placeOf(game.s, id);
    broadcast();
    toast(id === sandbox.ME ? 'Du bist wieder du selbst.' : `Du spielst jetzt ${p.name}.`);
  };
  switchRole = (step) => { const ids = game.s.players.map((p) => p.id); enter(ids[(ids.indexOf(who) + step + ids.length) % ids.length]); };
  const go = (scene) => {
    who = sandbox.ME;
    game.s.phase = 'lobby'; view = { ...game.view() }; // damit die Sendung wie neu beginnt
    const at = sandbox.launch(game, scene);
    broadcast();
    if (at) Object.assign(me, at, { pitch: 0 });
    toast(scene ? `Testraum: ${scene.group}, ${scene.name}` : 'Testraum: Schau dich in Ruhe um.');
  };
  for (const scene of sandbox.SCENES) {
    let box = [...$('scenes').children].find((x) => x.dataset.group === scene.group);
    if (!box) { box = el('div', {}, el('span', { className: 'label' }, scene.group), el('div')); box.dataset.group = scene.group; $('scenes').append(box); }
    box.lastChild.append(el('button', { type: 'button', onclick: () => { go(scene); lock(); } }, scene.name));
  }
  $('sandbox').hidden = false;
  let last = performance.now(), n = 0;
  setInterval(() => {
    const now = performance.now(), dt = Math.min(250, now - last);
    last = now;
    if (game.s.phase !== 'running') return;
    if (calm.checked) sandbox.hold(game.s, dt);
    sandbox.help(game, who);
    game.tick(dt);
    if (++n % 2 === 0 || game.s.phase !== 'running') broadcast();
  }, STEP / 2);
  go(null);
  if (debug) Object.assign(window, { game, go, scenes: sandbox.SCENES, switchRole: (n) => switchRole(n) });
}

function joinGame(name) {
  const net = joinRoom(ROOM_PREFIX, room, {
    onReady: () => { guest = net; net.send({ t: 'join', name }); },
    onMessage: (m) => {
      if (m.t === 'view') { setMessage(''); receive(m.v, m.id); }
      if (m.t === 'full') { setMessage('Die Sendung läuft schon oder die Crew ist voll. Versuch es nach der Runde noch mal.'); $('go').disabled = false; }
    },
    onLeave: () => { guest = view = null; me.lobby = true; hush(); hushMemes(); soundboard.cancel(); setMusic(null); document.exitPointerLock?.(); $('go').disabled = false; setMessage('Der Host ist weg. Die Sendung ist vorbei.'); showSheets(); },
    onError,
  });
  sendAct = (what, value) => net.send({ t: 'act', what, value });
  sendMove = (m) => net.send({ t: 'move', ...m });
}

$('copy').onclick = async () => {
  $('link').select();
  try { await navigator.clipboard.writeText($('link').value); $('copy').textContent = 'Kopiert'; } catch { /* Link ist markiert */ }
};

// ---------- Spielstand ----------
function receive(v, id) {
  const before = view?.phase, waited = !!view?.pre;
  if (!view) socialSeen = v.social.at(-1)?.id ?? 0;
  view = v;
  myId = me.id = id;
  receivedAt = performance.now();
  const mine = v.players.find((p) => p.id === id), wish = localStorage.getItem('voice');
  if (!before && mine && wish !== null && Number(wish) !== mine.voice) setTimeout(() => sendAct('voice', Number(wish))); // die Stimme vom letzten Mal
  if (v.phase === 'running' && before !== 'running') {
    const spots = v.pre ? L.DRESSING_SPAWNS : L.SPAWNS, spawn = spots[v.players.indexOf(mine) % spots.length], look = v.pre ? L.DOORS.dressing : L.HOST;
    Object.assign(me, { x: spawn[0], z: spawn[1], yaw: Math.atan2(spawn[0] - look.x, spawn[1] - look.z), pitch: 0, lobby: false, y: 0, vy: 0, low: false, eye: 1.62, place: null });
    drawBar(v.rundown);
    laughs = 0; newsSeen = 0; segmentSeen = null;
    spoken = {}; remarked.clear(); gossip.clear(); turn = {}; punch = null; filmLine = null; lineSeen = ladySeen = null;
    sendMove({ x: me.x, z: me.z, yaw: me.yaw, y: me.y, low: me.low });
  }
  if (v.phase === 'running' && !v.pre && (waited || before !== 'running')) { // jetzt sind wir auf Sendung, mit oder ohne Vorlauf
    play('jingle');
    rewind();
    turn = {};
    pauseTalk(2200);
    setMusic(0, 2.03); // genau nach dem Jingle
  }
  if (v.phase !== before) soundboard.cancel();
  if (v.phase === 'over' && before === 'running') {
    hushMemes();
    me.lobby = true;
    document.exitPointerLock?.();
    setMusic(null);
    setRush(0);
    hush();
    play(v.rating > 0 ? 'finale' : 'cancelled');
    if (v.rating > 0) setTimeout(() => play('shout'), 4300);
    setMusic(LOBBY, 6);
  }
  if (v.phase === 'lobby') { listen(0, 0, 0, 'studio'); setMusic(LOBBY); }
  if (v.phase !== before || v.phase !== 'running') { renderSheets(mine); showSheets(); }
  if (v.phase === 'running') renderHud();
  for (const e of v.social) if (e.id > socialSeen) { socialSeen = e.id; socialEvent(e); }
}

function showSheets() {
  const phase = view?.phase;
  const which = !view ? 'home' : phase === 'lobby' ? 'lobby' : phase === 'over' ? 'over' : locked || debug ? null : 'pause';
  for (const s of $('sheets').querySelectorAll('.sheet')) s.hidden = s.id !== which;
  if (!['lobby', 'over'].includes(which)) openPlan(false);
  $('hud').hidden = phase !== 'running' || which === 'pause';
}

function renderSheets(mine) {
  $('crew').replaceChildren(...view.players.map((p) => {
    const dot = el('i');
    dot.style.background = p.color;
    return el('li', {}, dot, el('span', {}, p.name + (p.id === myId ? ' (du)' : '')), el('span', {}, p.posts.map((o) => POSTS[o][0]).join(' und ')));
  }));
  $('invite').hidden = $('start').hidden = !isHost;
  $('hint').textContent = !isHost ? 'Warte, bis der Host startet.' : view.players.length < 2 ? 'Gedacht ab 2 Leuten. Allein kannst du dich schon mal umsehen.' : '';
  if (mine) {
    [...$('voices').children].forEach((b, i) => b.setAttribute('aria-pressed', i === mine.voice));
    $('post').textContent = `Deine Aufgabe: ${mine.posts.map((o) => POSTS[o][0]).join(' und ')}`;
    $('postText').textContent = `${mine.posts.map((o) => POSTS[o][1]).join(' ')} Bei Pannen darf jeder überall anpacken.`;
  }
  for (const box of document.querySelectorAll('.levels:not(#voices)')) {
    box.replaceChildren(...Object.entries(LEVELS).map(([id, l]) => {
      const b = el('button', { type: 'button', disabled: !isHost, onclick: () => chooseLevel(id) }, l.name);
      b.setAttribute('aria-pressed', id === view.difficulty);
      return b;
    }));
    const people = view.players.length;
    box.nextElementSibling.textContent = `${LEVELS[view.difficulty].text}. Für ${people} ${people === 1 ? 'Person' : 'Leute'} kommt etwa alle ${Math.round(tuning(people, view.difficulty).every / 1000)} Sekunden eine Panne.`;
  }
  renderPlan();
  const n = view.newspaper;
  if (n) {
    $('headline').textContent = n.title;
    $('finalRating').textContent = `Einschaltquote zum Schluss: ${n.rating} %`;
    $('moments').replaceChildren(...n.moments.map((m) => el('p', {}, m)));
    $('praise').textContent = [n.master, n.praise].filter(Boolean).join(' ');
    $('again').hidden = !isHost;
    $('wait').hidden = isHost;
  }
}

// ---------- Regieplan ----------
const planRows = [...document.querySelectorAll('.planRow')];
function openPlan(open, row) {
  const box = $('plan');
  if (open) { // wächst aus der Zeile, die ihn geöffnet hat
    box.classList.add('open');
    const r = row.getBoundingClientRect(), top = box.offsetTop - $('sheets').scrollTop;
    box.style.setProperty('--row', `${r.top + r.height / 2 - top}px`);
  }
  box.classList.toggle('open', open);
  box.inert = !open;
  for (const b of planRows) b.setAttribute('aria-expanded', open);
  if (open && box.getBoundingClientRect().bottom > innerHeight) box.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
const closePlan = () => { const row = planRows.find((b) => b.offsetParent), inside = $('plan').contains(document.activeElement); openPlan(false); if (inside) row?.focus(); };
for (const b of planRows) b.onclick = () => openPlan(!$('plan').classList.contains('open'), b);
$('planClose').onclick = closePlan;
addEventListener('keydown', (e) => { if (e.code === 'Escape' && $('plan').classList.contains('open')) closePlan(); });

const switches = []; // je Zeile: Schalter und welche Liste im Plan er ändert
const addSwitch = (list, id, name, note) => {
  const input = el('input', { type: 'checkbox', onchange: () => { const off = view.plan[list]; choosePlan({ ...view.plan, [list]: input.checked ? off.filter((x) => x !== id) : [...off, id] }); } });
  input.setAttribute('role', 'switch');
  const hint = el('small');
  switches.push({ list, id, input, hint, note });
  $('planList').append(el('li', { className: list === 'acts' ? 'sub' : '' }, el('label', {}, el('span', {}, name, hint), input)));
};
for (const [id, r] of Object.entries(RUBRICS)) {
  if (!r.slot) continue;
  addSwitch('off', id, r.name, (n) => (n < (r.min ?? 1) ? `ab ${r.min} Leuten` : id === 'guest' && n < 3 ? 'Auftritte ab 3 Leuten, bis dahin kommt Frau Krawuttke' : ''));
  if (id === 'guest') for (const [act, name] of Object.entries(guestShow.ACT_NAMES)) addSwitch('acts', act, name, () => '');
}
Object.assign($('planCount'), { ...COUNT, step: 1, oninput: () => choosePlan({ ...view.plan, count: $('planCount').valueAsNumber }) });
$('planAll').onclick = () => choosePlan({ ...PLAN, count: view.plan.count, pre: view.plan.pre });
$('pre').onchange = () => choosePlan({ ...view.plan, pre: $('pre').checked });

function renderPlan() {
  const { plan } = view, people = view.players.length, open = allowed(plan, people), names = open.map((id) => RUBRICS[id].name);
  const time = minutes(plan, people), all = !plan.off.length && !plan.acts.length;
  const what = all ? 'alles zufällig' : !plan.off.length ? 'Auftritte ausgewählt' : names.length < 3 ? names.join(' und ') : `${names.length} Rubriken zur Wahl`;
  for (const b of planRows) b.querySelector('span').textContent = `Sendung: ${time} Minuten, ${what}`;
  $('planLength').textContent = `rund ${time} Minuten, ${plan.count} Rubriken`;
  $('planCount').value = plan.count;
  $('planCount').setAttribute('aria-valuetext', $('planLength').textContent);
  for (const { list, id, input, hint, note } of switches) {
    const mates = switches.filter((x) => x.list === list).length, on = !plan[list].includes(id);
    input.checked = on;
    input.disabled = !isHost || (on && plan[list].length === mates - 1); // eine bleibt immer übrig
    hint.textContent = note(people);
    if (list === 'acts') input.closest('li').hidden = plan.off.includes('guest');
  }
  $('planCount').disabled = $('pre').disabled = !isHost;
  $('pre').checked = plan.pre;
  $('planAll').hidden = !isHost;
  $('planAll').disabled = all;
  $('planNote').hidden = isHost;
}

// Die Leiste mit den Rubriken der ausgelosten Sendung
function drawBar(rundown) {
  $('rundown').replaceChildren(...rundown.map((g) => {
    const li = el('li', { title: RUBRICS[g.id].name }, el('div', {}, el('i')));
    li.style.flex = g.until - g.from;
    return li;
  }));
}

let socialSeen = 0, laughs = 0, newsSeen = 0, segmentSeen = null, toastTimer;
const hintCards = new Map();

function toast(text, kind = '') {
  $('toast').textContent = text;
  $('toast').className = `glass shown ${kind}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('shown'), 4500);
}

const RESULT_SOUNDS = { 'goat-bad': 'burp', 'parcel-bad': 'ring', 'sneeze-good': 'sneeze', 'sneeze-bad': 'sneeze', 'applause-good': 'ovation', 'blackout-good': 'powerup', 'shop-good': 'kasse', 'show-good': 'cheer', 'spot-good': 'cheer', 'change-good': 'lock', 'weather-good': 'cheer', 'quiz-good': 'cheer', 'street-good': 'cheer', 'cook-good': 'plop', 'taste-good': 'cheer', 'taste-bad': 'gasp' };
function renderHud() {
  const v = view;
  $('rating').textContent = `${Math.round(v.rating)} %`;
  $('ratingBar').style.transform = `scaleX(${v.rating / 100})`;
  $('ratingBar').style.background = v.rating < 25 ? '#ff5a72' : v.rating < 45 ? '#ffc23d' : '#6fe39a';
  for (const li of $('trouble').children) li.classList.toggle('bad', v.trouble[li.dataset.key]);
  const part = segmentAt(v.rundown, v.t), now = part.n;
  $('segment').textContent = v.pre ? 'Vorlauf' : part.name;
  [...$('rundown').children].forEach((li, i) => {
    const { from, until } = v.rundown[i];
    li.classList.toggle('now', i === now);
    li.style.flex = until - from; // ein schneller Umbau verkürzt die Sendung
    li.querySelector('i').style.transform = `scaleX(${Math.max(0, Math.min(1, (v.t - from) / (until - from)))})`;
  });
  if (segmentSeen !== now && now >= 0) {
    if (segmentSeen !== null) { play('jingle'); setMusic(v.mishaps.some((m) => m.type === 'boss') ? null : part.song, 2.03); pauseTalk(2200); turn.since = performance.now(); toast(`Jetzt: ${part.name}`); }
    segmentSeen = now;
  }
  for (const e of v.news.filter((x) => x.id > newsSeen).reverse()) {
    newsSeen = e.id;
    toast(e.text, e.good ? 'good' : 'bad');
    const special = RESULT_SOUNDS[`${e.type}-${e.good ? 'good' : 'bad'}`];
    if (special === 'cheer') cheer(); else if (special) play(special, special === 'sneeze' ? STUDIO(v.host) : null, special === 'sneeze' ? 1.8 : 1);
    if (special === 'sneeze') pauseTalk(1200);
    if (special === 'ovation') cheeredAt = performance.now() + 4000; // danach erst mal Ruhe im Saal
    if (e.item) { punch = { pool: e.type === 'prop' && !e.good ? 'noProp' : e.item, good: e.good }; pauseTalk(400); }
    if (e.type === 'curse' && e.good && performance.now() - beepedAt > 1500) { play('beep', { x: v.host.x, z: v.host.z, room: 'studio' }); bleep(); } // ein Kollege hat gepiept
    if (!special || !e.good) setTimeout(() => play(e.good ? 'good' : 'bad'), special ? 700 : 0);
    if (!e.good && e.type !== 'silly') play('gasp', AUDIENCE, 1.2);
  }

  if (v.laughs > laughs) { laughs = v.laughs; play('laugh', AUDIENCE, 1.6); }

  // Hilfe hängt vom Raum ab: Was man nicht sieht, müssen die anderen sagen
  const here = L.roomOf(me.x, me.z), seen = new Set(), cards = [];
  for (const m of v.mishaps) {
    const def = MISHAPS[m.type], texts = m.phase === 'warn' ? def.omen ?? def.hints : def.hints;
    const mine = v.players.find((p) => p.id === myId)?.item;
    const text = m.type === 'fire' && m.phase === 'on' && mine === 'extinguisher' ? 'Du hast den Feuerlöscher. Ab zum Herd!'
      : m.type === 'prop' && mine && mine !== 'extinguisher' ? 'Bring es dem Moderator auf die Bühne!'
      : m.type === 'goat' && m.holder === myId ? 'Du hast die Ziege. Bring sie zur braunen Tür!'
      : texts.all ?? texts[here];
    if (text) cards.push({ key: `${m.id}${m.phase}`, text, kind: `${m.phase === 'warn' ? 'omen' : ''} ${m.type === 'boss' && m.phase === 'on' ? 'freeze' : ''}`, bar: m.type === 'goat' && m.phase === 'on' ? 1 - m.eaten : m.left / m.total });
  }
  if (v.speaker === 'guest' && here === 'control') { const on = cameras.shooting(v, 'guest')[0]; if (on !== undefined) cards.push({ key: 'guest', text: `Der Studiogast redet. Schalte auf Kamera ${on + 1}!` }); }
  const st = v.stage, held = v.players.find((p) => p.id === myId)?.item, bar = st?.total ? Math.max(0, st.left / st.total) : undefined;
  for (const c of [standin.card(v, myId, here), outside.card(v, myId, here), cameras.card(v, myId, here), curtain.card(v, myId, here), change.card(v, myId, here), actorCard(v, myId), cooking.card(v, myId, here), shopping.card(v, myId, here), weather.card(v, myId, here), contest.card(v, myId, here), spotCard(v, myId), guestShow.card(v, myId, here)]) if (c) cards.unshift(c);
  const shot = v.players.find((p) => p.id === myId)?.shot ?? 0;
  $('edge').style.opacity = v.spot?.who === myId ? 1 : Math.min(1, shot / CAUGHT);
  // Im Testraum hört man auch, was Regie und Ton sagen würden
  if (testing) for (const [room, title] of [['control', 'Regie'], ['booth', 'Ton']]) {
    const mate = v.players.findLast((p) => p.id !== myId && ![st?.who, st?.rep, st?.op, v.standin?.who].flat().includes(p.id));
    if (room === here || !mate) continue;
    for (const f of [standin, outside, cooking, shopping, weather, contest, guestShow]) { const c = f.card(v, mate.id, room); if (c && !cards.some((x) => x.text === c.text)) cards.push({ key: room + c.key, text: `${title}: ${c.text}` }); }
  }
  if (st?.kind === 'clip' && st.phase !== 'back') {
    const control = here === 'control';
    cards.push({ key: `clip${st.phase}`, bar: st.phase === 'black' ? undefined : bar, kind: st.phase === 'black' ? 'freeze' : '', text: {
      wait: control ? 'Film ab! Drück den gelben Knopf links am Pult.' : 'Gleich kommt ein Einspieler. Die Regie muss den Film starten!',
      run: control ? 'Der Film läuft. Schalte zurück ins Studio, sobald er endet!' : 'Ihr seid nicht auf Sendung. Schnell aufräumen!',
      over: control ? 'Jetzt zurück ins Studio! Gelber Knopf!' : 'Der Film ist aus. Die Regie muss zurückschalten!',
      black: control ? 'Schwarzbild! Gelber Knopf links am Pult!' : 'Schwarzbild! Die Regie muss zurückschalten!',
    }[st.phase] });
  }
  if (v.pre) { // vor der Sendung zählt nur die Absprache
    const jobs = v.players.find((p) => p.id === myId)?.posts ?? [];
    cards.splice(0, cards.length, ...preshow.cards(v, myId, `Deine Aufgabe: ${jobs.map((o) => POSTS[o][0]).join(' und ')}. ${jobs.map((o) => POSTS[o][1]).join(' ')}`));
  }
  for (const { key, text, kind = '', bar } of cards) {
    seen.add(key);
    if (!hintCards.has(key)) {
      const li = el('li', { className: `glass ${kind}` }, el('span'), el('div', { hidden: bar === undefined }, el('i')));
      hintCards.set(key, li);
      $('hints').append(li);
    }
    const li = hintCards.get(key);
    li.firstChild.textContent = text;
    li.querySelector('i').style.transform = `scaleX(${bar ?? 1})`;
  }
  for (const [key, li] of hintCards) if (!seen.has(key)) { li.remove(); hintCards.delete(key); }
}

// ---------- Miteinander ----------
function socialEvent({ type, from, to, dx, dz, sound }) {
  const p = view.players.find((q) => q.id === from), mine = to === myId;
  if (!p) return;
  if (type === 'board') return memeEvent(p, sound);
  world.gesture(from, type);
  if (type === 'five') world.gesture(to, 'five');
  if (type === 'push') world.gesture(to, 'stumble');
  const at = view.phase !== 'running' || from === myId || (mine && type !== 'offer') ? null : { x: p.x, z: p.z, room: L.roomOf(p.x, p.z) };
  // Jeder in der Crew hat seine Stimme und je Emote zwei Rufe. Beim Schubsen meldet sich der Geschubste
  const speaker = type === 'push' ? view.players.find((q) => q.id === to) ?? p : p, line = lineOf(type, speaker.voice + VOICES.length * Math.floor(Math.random() * 2));
  if (line) shout(line, at); else play(type === 'give' ? 'pickup' : type, at);
  if (from === myId) said(EMOTES.find((e) => e.id === type)?.icon ?? { offer: '✋', five: '✨' }[type]);
  if (type === 'five' && mine) said('✨');
  if (type === 'offer' && mine) toast(`${p.name} will einen High five. Schau hin und drück E!`);
  if (type === 'give' && mine) toast(`${p.name} hat dir etwas in die Hand gedrückt.`);
  if (type === 'push' && mine) { shove.x += dx * 9; shove.z += dz * 9; toast(`${p.name} hat dich geschubst.`); }
}
// Soundboard: Wer die Datei nicht hat, hört die nachgesprochene Fassung in der Stimme des Spielers
const memeTurn = new Map(); // Spieler-ID -> laufende Nummer, ein neuer Spruch bricht die Folgen des alten ab
async function memeEvent(p, id) {
  const entry = BOARD.find((b) => b.id === id);
  if (!entry) return;
  const turn = (memeTurn.get(p.id) ?? 0) + 1;
  memeTurn.set(p.id, turn);
  if (p.id === myId) said(entry.icon);
  const own = memes.get(id), buffer = own ?? await backup(id, p.voice);
  if (memeTurn.get(p.id) !== turn || !view) return;
  const cues = own || !buffer ? entry.cues ?? [] : backupCues(id, p.voice, buffer.duration);
  world.gesture(p.id, `meme:${id}`, buffer ? { seconds: buffer.duration, cues, mouth: mouthOf(buffer) } : undefined);
  const at = view.phase !== 'running' || p.id === myId ? null : { x: p.x, z: p.z, room: L.roomOf(p.x, p.z) };
  if (buffer) playMeme(p.id, buffer, at);
  const later = (seconds, fn) => setTimeout(() => { if (memeTurn.get(p.id) === turn && view) fn(); }, seconds * 1000);
  if (id === 'man' && !own) later(cues[0] ?? 0.2, () => play('thud', at));
  if (id === 'hast-du-n-problem') later(cues[0] ?? 2.15, () => slap(p, !own));
  if (id === 'brotaufstrich') later((buffer?.duration ?? entry.seconds) - 0.1, () => laughAt(p));
}
// Die Backpfeife trifft, wer direkt davor steht. In der Lobby (Gruppenbild) den Nebenmann
function slap(from, sound) {
  const p = view.players.find((q) => q.id === from.id);
  if (!p) return;
  let target;
  if (view.phase === 'running') {
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    const near = (q) => Math.hypot(q.x - p.x, q.z - p.z);
    target = view.players.filter((q) => q.id !== p.id && near(q) < 1.9 && ((q.x - p.x) * fx + (q.z - p.z) * fz) > near(q) * 0.5).sort((a, b) => near(a) - near(b))[0];
  } else {
    const i = view.players.indexOf(p);
    target = view.players[i + 1] ?? view.players[i - 1];
  }
  if (!target) return;
  world.gesture(target.id, 'slapped');
  if (sound) play('slap', target.id === myId || view.phase !== 'running' ? null : { x: target.x, z: target.z, room: L.roomOf(target.x, target.z) });
  if (target.id === myId) { said('💫'); toast(`${p.name} hat dir eine geknallt.`); }
}
// Über „Nee, Brotaufstrich“ lachen alle, die nah genug stehen
function laughAt(from) {
  const p = view.players.find((q) => q.id === from.id);
  if (!p) return;
  const near = view.players.filter((q) => q.id !== p.id && (view.phase !== 'running' || Math.hypot(q.x - p.x, q.z - p.z) < 5));
  for (const q of near) world.gesture(q.id, 'laughing');
  if (near.length) play('laugh', view.phase !== 'running' || p.id === myId ? null : { x: p.x, z: p.z, room: L.roomOf(p.x, p.z) }, 0.8);
}
function said(icon) {
  if (!icon) return;
  $('said').textContent = icon;
  $('said').getAnimations().forEach((a) => a.cancel());
  $('said').animate(reduced.matches ? [{ opacity: 1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }]
    : [{ opacity: 0, transform: 'translate(-50%, 1.5rem) scale(.6)' }, { opacity: 1, transform: 'translate(-50%, 0)', offset: 0.18 }, { opacity: 1, transform: 'translate(-50%, 0)', offset: 0.8 }, { opacity: 0, transform: 'translate(-50%, -.6rem)' }], { duration: 1300, easing: 'cubic-bezier(.22, 1, .36, 1)' });
}
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const shove = { x: 0, z: 0 };
let emotedAt = 0;
function emote(i) {
  const now = performance.now();
  if (!EMOTES[i] || now - emotedAt < 600) return;
  emotedAt = now;
  $('emotes').classList.remove('open');
  sendAct('emote', i);
}
$('emoteList').append(...EMOTES.map((e, i) => el('li', {}, el('kbd', {}, i + 1), `${e.icon} ${e.name}`)));
// Stimme aussuchen, mit Hörprobe. Die Wahl gilt auch beim nächsten Mal
const pickVoice = (i) => { localStorage.setItem('voice', i); sendAct('voice', i); };
$('voices').append(...VOICES.map((name, i) => el('button', { type: 'button', onclick: () => { pickVoice(i); const line = lineOf('wave', i); if (line) shout(line); } }, name)));
$('lobbyEmotes').append(...EMOTES.map((e, i) => el('button', { type: 'button', title: e.name, ariaLabel: e.name, onclick: () => emote(i) }, e.icon)));

// ---------- Steuerung ----------
function lock() {
  if (debug) return;
  Promise.resolve($('view').requestPointerLock?.()).catch(() => {}); // klappt es nicht, bleibt die Karte mit "Ins Studio" offen
}
$('resume').onclick = lock;
$('view').addEventListener('click', () => { if (view?.phase === 'running' && !locked) lock(); });
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === $('view'); keys.clear(); release(); soundboard.cancel(); showSheets(); });
let sensitivity = Number(localStorage.getItem('sensitivity') ?? 100);
addEventListener('mousemove', (e) => {
  if (!locked || soundboard.move(e.movementX, e.movementY)) return;
  me.yaw -= e.movementX * 0.0022 * sensitivity / 100;
  me.pitch = Math.max(-1.45, Math.min(1.45, me.pitch - e.movementY * 0.0022 * sensitivity / 100));
});
const playing = () => view?.phase === 'running' && (locked || debug);
addEventListener('keydown', (e) => {
  if (!playing()) return;
  if (testing && e.code === 'Tab') { e.preventDefault(); if (!e.repeat) { keys.clear(); release(); switchRole(e.shiftKey ? -1 : 1); } return; }
  if (/^(Key[WASDEC]|Arrow|Space)/.test(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'KeyE') press();
  if (!$('rig').hidden && view.stage?.act === 'juggle' && /^(KeyA|KeyD|ArrowLeft|ArrowRight)$/.test(e.code)) play(rig.key(/A$|Left$/.test(e.code) ? -1 : 1) ? 'five' : 'land', null, 0.5);
  if (e.code === 'KeyF' && target?.mate) sendAct('push', target.mate);
  if (e.code === 'KeyQ') soundboard.hold();
  if (/^(Digit|Numpad)[1-6]$/.test(e.code)) { const op = cameras.opOf(view, myId), i = e.code.at(-1) - 1; if (!op || op.hand) emote(i); else if (L.CAMS[i]) { play('click'); sendAct(`pick${i}`); } } // am Joystick wählen die Ziffern die Kamera
});
addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (e.code === 'KeyE') release();
  if (e.code === 'KeyQ' && soundboard.release() && playing()) $('emotes').classList.toggle('open');
});
addEventListener('mousedown', (e) => { if (locked && e.button === 0 && !soundboard.open) press(); });
addEventListener('mouseup', release);
addEventListener('wheel', (e) => { if (playing() && view.field.by === myId && e.deltaY) sendAct('zoom', -Math.sign(e.deltaY)); }, { passive: true }); // Kamera 4 auf der Schulter
addEventListener('resize', () => { if (gripped !== null) world.setFinder($('finder').getBoundingClientRect()); });
addEventListener('blur', () => { keys.clear(); release(); soundboard.cancel(); });

$('volume').value = getVolume();
$('volume').oninput = () => setVolume(Number($('volume').value));
for (const id of ['music', 'lobbyMusic']) {
  $(id).value = getMusic();
  $(id).oninput = () => { setMusicVolume(Number($(id).value)); $('music').value = $('lobbyMusic').value = getMusic(); };
}
$('fov').value = localStorage.getItem('fov') ?? 62;
$('fov').oninput = () => { localStorage.setItem('fov', $('fov').value); world.setFov(Number($('fov').value)); };
world.setFov(Number($('fov').value));
$('sensitivity').value = sensitivity;
$('sensitivity').oninput = () => { sensitivity = Number($('sensitivity').value); localStorage.setItem('sensitivity', sensitivity); };
$('quality').checked = localStorage.getItem('quality') !== 'low';
$('quality').onchange = () => { const q = $('quality').checked ? 'high' : 'low'; localStorage.setItem('quality', q); world.setQuality(q); };
world.setQuality($('quality').checked ? 'high' : 'low');

// ---------- Anfassen ----------
let target = null, holding = null;
const forward = new THREE.Vector3(), toTarget = new THREE.Vector3();

function findTarget() {
  forward.set(-Math.sin(me.yaw) * Math.cos(me.pitch), Math.sin(me.pitch), -Math.cos(me.yaw) * Math.cos(me.pitch));
  if (change.heldBy(view, myId)) return { id: 'letgo', label: 'Loslassen' };
  if (cameras.opOf(view, myId)) return { id: 'drop', label: 'Loslassen' };
  const here = L.roomOf(me.x, me.z);
  let best = null, bestAngle = Infinity;
  for (const t of world.targets(view, me)) {
    toTarget.copy(t.pos).sub(world.camera.position);
    const flat = Math.hypot(toTarget.x, toTarget.z), angle = toTarget.angleTo(forward);
    if (flat > t.range || L.roomOf(t.pos.x, t.pos.z) !== here) continue;
    if (angle < (t.tight ? 0.2 : t.wide ? 0.6 : 0.42) && angle < bestAngle) { best = t; bestAngle = angle; }
  }
  if (!best && outside.canTurn(view, myId)) best = { id: 'turn', label: view.stage.mic === 'self' ? 'Mikro hinhalten' : 'Mikro zu dir' };
  if (!best && view.mishaps.some((m) => m.type === 'applause')) best = { id: 'clap', label: 'Klatschen' };
  // Mitspieler nur, wenn nichts Wichtigeres im Blick ist
  const mine = view.players.find((p) => p.id === myId);
  if (!best) for (const p of view.players) {
    if (p.id === myId || Math.hypot(p.x - me.x, p.z - me.z) > 2.3 || L.roomOf(p.x, p.z) !== here) continue;
    const angle = toTarget.set(p.x, 1.35, p.z).sub(world.camera.position).angleTo(forward);
    if (angle > 0.42 || angle > bestAngle) continue;
    bestAngle = angle;
    const give = mine?.item && !p.item, offered = p.five?.to === myId && view.t - p.five.t < 3000;
    best = { id: 'mate', mate: p.id, act: give ? 'give' : 'five', label: give ? `An ${p.name} weitergeben` : offered ? `Bei ${p.name} einschlagen` : `High five mit ${p.name}` };
  }
  return best;
}

const PRESS_SOUNDS = { cut: 'click', quieter: 'click', louder: 'click', lever: 'lever', beep: 'beep', cable: 'snip', clap: 'clap', goat: 'goat', extinguisher: 'pickup', fire: 'spray', cam: 'rattle', fuse: 'lever', prop: 'pickup', host: 'pickup', fan: 'squeal', coffee: 'coffee', laugh: 'click', grip: 'lock', stick: 'click', drop: 'lock', table: 'lock', mic: 'pickup', shoulder: 'lock', ask: 'click', turn: 'rustle', shoo: 'click', price: 'click', film: 'lever', sit: 'seat', sign: 'pickup', chair: 'seat', read: 'click', hide: 'pickup', pull: 'pickup', stack: 'pickup', toss: 'toss', grab: 'lock', letgo: 'lock', sun: 'click', wind: 'lever', thunder: 'click', tool: 'pickup', pour: 'pickup', desk: 'seat', answer: 'buzzer', mark: 'seat', feed: 'pickup', throw: 'plop', stir: 'stir', cool: 'click', curtain: 'pickup' };
const sound = (id) => play(id === 'prop0' ? 'quack' : PRESS_SOUNDS[id.replace(/\d/, '')]);
function press() {
  if (!playing() || !target) return;
  $('prompt').classList.add('down');
  if (target.mate) return sendAct(target.act, target.mate);
  sound(target.id);
  me.holding = !!target.hold;
  if (target.hold) { holding = { id: target.id, since: performance.now(), time: target.hold * 1000 }; return; }
  world.press(target.id);
  if (target.id === 'beep') { beepedAt = performance.now(); bleep(); }
  sendAct(target.id, target.id === 'beep' ? me.curse?.progress ?? 0 : target.id === 'laugh' ? laughTiming() : target.value); // Timing lokal gemessen, damit Lag nicht stört
}
function release() { holding = null; me.holding = false; $('prompt').classList.remove('down'); }

// Wo jemand festsitzt: im Sessel, am Pult, an der Kulisse, am Tisch oder im Publikum
const placeOf = (v, id) => (guestShow.onChair(v) === id ? 'chair' : contest.deskOf(v, id) >= 0 ? 'desk' : onMark(v) === id ? 'mark' : standin.presenter(v) === id ? 'table' : v.seat === id ? 'crowd' : null);

// ---------- Umgebungsgeräusche ----------
const nextSound = {}, gossip = new Set();
const every = (name, ms, now, fn) => { if (now >= (nextSound[name] ?? 0)) { nextSound[name] = now + Math.max(ms, fn() || 0); } }; // Aufnahmen dürfen ausreden
const STUDIO = (p) => ({ ...p, room: 'studio' });
const AUDIENCE = { x: 5, z: 5.5, room: 'studio' };
// Das Publikum jubelt immer nur einmal zur gleichen Zeit, auch wenn es zwei Gründe hat
let cheeredAt = -Infinity;
function cheer() { const now = performance.now(); if (now - cheeredAt < 4500) return; cheeredAt = now; play('cheer', AUDIENCE, 1.3); }
const rolled = {}; // wo eine Kulisse beim letzten Bild stand
let filmPhase = null; // damit Start und Schwarzbild nur einmal klingen
function ambience(now) {
  const find = (type) => view.mishaps.find((m) => m.type === type), here = L.roomOf(me.x, me.z);
  const goat = find('goat'), fire = find('fire'), parcel = find('parcel'), boss = find('boss');
  const once = (name, m, fn) => { if (nextSound[name] !== m.id) { nextSound[name] = m.id; fn(); } };
  const phase = view.stage?.kind === 'clip' ? view.stage.phase : null;
  if (phase !== filmPhase) { filmPhase = phase; if (phase === 'run') play('filmstart'); if (phase === 'black') play('static'); }
  const looks = boss?.phase === 'on', blackout = find('blackout'), fan = find('fan');
  // Während des Films läuft seine eigene Musik, beim Schwarzbild keine
  setMusic(view.pre ? LOBBY : boss || blackout?.phase === 'on' ? null : offAir(view.stage) && view.stage.phase !== 'black' ? CLIP : segmentAt(view.rundown, view.t).song);
  setRush(blackout || boss ? 0 : [0, 0.35, 0.8, 1][Math.min(3, view.mishaps.length)]);
  if (goat) every('goat', goat.phase === 'warn' ? 1700 : 3400, now, () => play('goat', STUDIO(goat), 1.3));
  if (goat?.eaten > 0 && !goat.holder) every('munch', 900, now, () => play('munch', STUDIO(goat)));
  if (fire) every('fire', 400, now, () => play('crackle', STUDIO(L.STOVE), fire.phase === 'warn' ? 0.5 : 1.4));
  if (parcel) every('parcel', parcel.left < 8000 ? 250 : 500, now, () => play('tick', STUDIO(L.PARCEL_SPOTS[parcel.spot]), 1.5));
  if (find('sneeze')) every('sneeze', 1100, now, () => play('inhale', STUDIO(view.host), 1.8));
  if (boss?.phase === 'warn') every('boss', 620, now, () => play('bossStep', { ...L.EXIT, room: 'flur' }, 3.5));
  if (looks) { once('door', boss, () => play('door', STUDIO(L.EXIT), 1.3)); every('heart', 850, now, () => play('heartbeat')); }
  if (blackout?.phase === 'warn') once('flicker', blackout, () => play('flicker'));
  if (blackout?.phase === 'on') once('dark', blackout, () => play('powerdown'));
  if (fan) every('fan', fan.phase === 'warn' ? 1300 : 2100, now, () => play('squeal', fan.phase === 'warn' ? { ...L.EXIT, room: 'flur' } : STUDIO(fan), 1.3) + 500);
  // Kochen: Das Zischen kommt nur über die Kopfhörer in der Tonkabine, bis der Topf wirklich raucht
  const pot = view.stage?.kind === 'cooking' ? view.stage : null;
  if (pot?.hot && (L.roomOf(me.x, me.z) === 'booth' || pot.hot > cooking.SMOKE)) every('hiss', 620, now, () => play('hiss', pot.hot > cooking.SMOKE ? STUDIO(L.STOVE) : null, pot.hot > cooking.SMOKE ? 1.2 : 0.8));
  if (pot?.phase === 'step' && pot.alone) every('stir', 900, now, () => play('stir', STUDIO(L.STOVE), 0.8));
  // Wetter hört jeder, der im Studio ist oder in der Nähe
  const sky = weather.running(view.stage, view.t);
  if (sky.includes('rain')) every('rain', 750, now, () => play('rain', STUDIO(view.host), 1.2));
  if (sky.includes('snow')) every('snow', 420, now, () => play('flakes', STUDIO(view.host)));
  if (sky.includes('wind')) every('wind', 1000, now, () => play('wind', STUDIO(L.WIND), 1.2));
  if (sky.includes('thunder')) every('thunder', 2600, now, () => play('thunder', { ...L.THUNDER, room: 'booth' }, 2));
  // Die braune Tür schwenkt auf oder zu, beim Chef knallt sie. Im Flur summen die Röhren
  const door = world.doorOpen();
  if (door !== rolled.door) { if (rolled.door !== undefined && !boss) play('doorbrown', STUDIO(L.EXIT)); rolled.door = door; }
  const inner = doors.isOpen(view, 'dressing');
  if (inner !== rolled.inner) { if (rolled.inner !== undefined) play('doorbrown', { ...L.DOORS.dressing, room: 'flur' }, 0.8); rolled.inner = inner; }
  if (here === 'flur') every('hallway', 4200, now, () => { play('hallway', null, 0.7); }); // überlappt, damit keine Lücke entsteht
  // Straße: hört, wer draußen ist, und alle anderen über die Sendung oder die offene Tür
  if (outside.doorOpen(view) || door || ['flur', 'street'].includes(here)) {
    every('street', 1900, now, () => play('street', here === 'street' ? null : { ...L.WAY_OUT, room: 'street' }, 0.8));
    if (view.stage?.bus && view.t < view.stage.bus.until) once('bus', { id: view.stage.bus.from }, () => play('bus', here === 'street' || here === 'booth' ? null : { ...L.WAY_OUT, room: 'street' }));
  }
  if (view.curtain && view.curtain.open !== rolled.curtain) { if (rolled.curtain !== undefined) play('curtain', STUDIO(L.CURTAIN)); rolled.curtain = view.curtain.open; }
  for (const k of view.sets ?? []) if (k.holders.length) { const was = rolled[k.id]; rolled[k.id] = { x: k.x, z: k.z }; if (was && L.distance(was, k) > 0.02) every(`roll${k.id}`, 330, now, () => play('roll', STUDIO(k))); }
  if (view.mood < 0.25 || find('applause')) every('snore', 2300, now, () => play('snore', AUDIENCE, 1.2));
  else if (view.mood < 0.5 && !looks) every('yawn', 3500, now, () => play('yawn', AUDIENCE, 1.2)); // gleich schlafen sie ein
  // Getuschelt wird, wenn etwas passiert, das der Saal mitbekommt
  for (const m of view.mishaps) if (m.phase === 'on' && !['boss', 'camera', 'applause'].includes(m.type) && !gossip.has(m.id)) { gossip.add(m.id); if (!looks) play('murmur', AUDIENCE, 1.4); }
  if (view.mood > 0.97) cheer();
  if (view.pre) {
    if (view.pre.at < L.CROWD_SEATED) every('crowdin', 5200, now, () => play('crowdin', AUDIENCE, 0.9)); // überlappt, damit keine Lücke entsteht
    else every('seats', 2600, now, () => play('murmur', AUDIENCE, 1.4));
    if (view.pre.clap) once('rehearse', { id: 'done' }, cheer); else nextSound.rehearse = null;
    if (view.pre.go) every('count', 1000, now, () => { play('tick', null, 1.2); });
  }
  // Beim Jonglieren ruft der Saal, was er sehen will
  const wish = wishIndex(view.stage);
  if (wish !== rolled.wish) { rolled.wish = wish; nextSound.wish = now + 900; }
  if (wish >= 0) every('wish', 5200, now, () => { const line = lineOf('crowdWish', wish); if (line) shout(line, AUDIENCE); else play('murmur', AUDIENCE, 1.6); });
  me.funny = laughTiming() === 1;
  talk(now, find, looks);
}

// ---------- Was auf der Bühne gesagt wird ----------
// Alle Mitspieler zählen gleich mit und hören deshalb dieselben Sätze
const REMARKS = { goat: 'hostGoat', fire: 'hostFire', blackout: 'hostBlackout', fan: 'hostFan', prop: 'hostProp' };
let spoken = {}, remarked = new Set(), turn = {}, beepedAt = 0, punch = null; // punch = Pointe, die gleich fällt oder gerade läuft
let jokeAt = -Infinity; // wann der Moderator seinen Satz beendet, kurz danach sitzt ein Lacher
const hostSays = (ms, guest) => { if (!guest) jokeAt = performance.now() + ms; return ms; };
const laughTiming = () => { const d = performance.now() - jokeAt; return d < -200 ? -1 : d < 1500 ? 1 : 0; };
let filmLine = null; // null = kein Film, sonst Nummer des nächsten Satzes
let lineSeen = null, ladySeen = null; // zuletzt gesprochene Vorgabe, letzter Besuch von Frau Krawuttke
const next = (pool, start = view.round * 3) => lineOf(pool, start + (spoken[pool] ?? 0));
const pauseTalk = (ms) => { hush(); nextSound.talk = performance.now() + ms; };
// Wo jemand draußen spricht: für Leute auf der Straße am Ort, für alle anderen (und einen selbst) ohne Ort
const streetVoice = () => {
  if (L.roomOf(me.x, me.z) !== 'street' || view.stage?.asked == null) return null;
  const who = view.line.pool === 'street' ? L.PASSERS[view.stage.asked] : outside.reporter(view);
  return !who || who.id === myId ? null : { x: who.x, z: who.z, room: 'street' };
};
function talk(now, find, silent) {
  // Wer draußen dreht, hat das Studio im Ohr und hört es nicht durch die Wand
  const curse = find('curse'), guest = view.speaker === 'guest' && !curse && !punch, at = view.stage?.kind === 'outside' && L.roomOf(me.x, me.z) === 'street' ? null : STUDIO(guest ? L.GUEST : view.host), loud = 0.85 + view.level * 0.65;
  if (silent || find('sneeze')) return hush();
  if (offAir(view.stage)) { // Jetzt spricht der Film, überall gleich laut
    if (filmLine === null) { hush(); filmLine = 0; }
    const t = view.stage.phase === 'run' ? (RUN - view.stage.left) / 1000 : Infinity, cue = CLIPS[view.stage.clip].lines[filmLine];
    if (cue && t >= cue.at && t < cue.at + 2) { const line = lineOf(`clip${view.stage.clip + 1}`, filmLine); if (line) say(line, null, 1); filmLine++; }
    return;
  }
  if (filmLine !== null) { filmLine = null; pauseTalk(300); }
  // Fragen und Antworten von der Straße kommen draußen von dem, der redet, und drinnen über die Sendung, nie dumpf durch die Wand
  if (outside.FIELD_POOLS.includes(view.line?.pool) && outside.onAir(view)) aimMouth(streetVoice(), 1); else aimMouth(at, loud);
  if (curse) return swear(now, curse, at, loud);
  // Sätze, die der Host vorgibt: Aufruf, Fragen, Ansagen
  if (view.lady && view.lady.from !== ladySeen) { ladySeen = view.lady.from; turn = { who: view.speaker, since: now, n: 0 }; }
  if (view.line && view.line.id !== lineSeen) {
    lineSeen = view.line.id;
    const line = lineOf(view.line.pool, view.line.i);
    if (outside.FIELD_POOLS.includes(view.line.pool)) { nextSound.talk = now + (line ? say(line, streetVoice(), 1) : (hush(), play('guest', streetVoice()), 1800)) + 700; return; }
    nextSound.talk = now + (line ? hostSays(say(line, at, loud)) : (hush(), play('phrase', at, loud), 1800)) + 700;
    turn.since = now + 4000;
    return;
  }
  if (view.pre) return; // vor der Sendung sagt er nur, was der Host vorgibt
  if (outside.onAir(view)) return; // draußen redet die Crew
  if (view.standin) return; // am Tisch redet jetzt jemand aus der Crew
  if (view.stage?.kind === 'guest' && ['call', 'show'].includes(view.stage.phase)) return; // jetzt redet die Crew
  if (turn.who !== view.speaker) { turn = { who: view.speaker, since: now, n: (turn.n ?? -1) + (view.speaker === 'host') }; if (!punch) pauseTalk(250); }
  if (now < (nextSound.talk ?? 0)) return;
  if (punch?.told) return void (punch = null);
  // Interview: je Sprecherwechsel ein Redebeitrag, Frage und Antwort haben dieselbe Nummer. Je Sendung ein anderes Gespräch
  const part = segmentAt(view.rundown, view.t), size = guest ? 3 : 4;
  if (part?.guest && view.lady && !punch && !turn.said) {
    turn.said = true;
    const line = turn.n < size && lineOf(guest ? 'guest' : 'hostTalk', view.lady.talk * size + turn.n);
    if (line && now - turn.since < 5000 && view.t + line.buffer.duration * 1000 < part.until) { nextSound.talk = now + hostSays(say(line, at, loud), guest) + 300; return; }
  }
  const remark = !guest && !punch && view.mishaps.find((m) => REMARKS[m.type] && m.phase === 'on' && !remarked.has(m.id));
  const pool = punch ? punch.pool : guest ? 'guest' : remark ? REMARKS[remark.type] : spoken.hostHello ? part.lines : 'hostHello';
  const line = next(pool, pool === 'hostHello' ? view.round : undefined);
  if (part?.guest && view.lady && !punch && line && (turn.n < 3 || view.t + line.buffer.duration * 1000 > part.until)) return; // erst nach dem Gespräch ist Platz für anderes
  if (remark) remarked.add(remark.id);
  spoken[pool] = (spoken[pool] ?? 0) + 1;
  if (punch) {
    const p = punch, time = line ? hostSays(say(line, at, loud)) : 0;
    p.told = true;
    nextSound.talk = now + time + 1800; // Zeit zum Lachen, oder für die peinliche Stille
    if (p.good) setTimeout(() => { if (punch === p && view.phase === 'running') play('laugh', AUDIENCE, 1.6); }, time + 100);
    return;
  }
  if (!line) { nextSound.talk = now + 2300 + Math.random() * 1100; return void play(guest ? 'guest' : 'phrase', at, loud); }
  nextSound.talk = now + hostSays(say(line, at, loud), guest) + 900;
}
// Der Fluch: Das schlimme Wort fällt genau dann, wenn der Balken in der Tonkabine rot ist
const curseIndex = (m) => CURSES.findIndex(([start]) => start === m.sentence[0]), curseLine = (m) => lineOf('hostCurse', curseIndex(m));
function swear(now, m, at, loud) {
  if (turn.curse !== m.id) { turn.curse = m.id; turn.sworn = turn.grumbled = false; pauseTalk(0); play('rude', at, loud); }
  if (m.phase !== 'on' || !me.curse || turn.sworn) return;
  const i = curseIndex(m), line = curseLine(m);
  if (!line) return void every('talk', 760, now, () => play('mumble', at, loud));
  const wait = (me.curse.start - me.curse.progress) * m.total - line.from * 1000, grumble = lineOf('hostGrumble', i);
  if (wait <= 0) { turn.sworn = true; nextSound.talk = now + say(line, at, loud, -wait / 1000) + 900; } // reicht die Zeit nicht, steigt er mitten im Satz ein
  else if (!turn.grumbled) { turn.grumbled = true; if (grumble && wait > grumble.buffer.duration * 1000 + 150) say(grumble, at, loud); }
}

// Ruckelt es dauerhaft, schaltet das Spiel einmal selbst auf einfache Grafik um
let slow = 0;
function watchSpeed(dt) {
  if (slow < 0 || document.hidden || localStorage.getItem('quality')) return;
  slow = dt > 0.04 ? slow + dt : Math.max(0, slow - dt);
  if (slow < 4) return;
  slow = -1;
  $('quality').checked = false;
  world.setQuality('low');
  toast('Grafik vereinfacht, damit es flüssig läuft. Ändern kannst du das mit Esc.');
}

// Turm und Jonglieren: Anzeige und Tasten des Studiogasts
const rig = createRig((what, value) => sendAct(what, value), beat);
function runRig(dt, now, on) {
  const st = view.stage, busy = guestShow.onChair(view) === myId && ['tower', 'juggle'].includes(st.act) && !view.mishaps.some((m) => m.type === 'boss' && m.phase === 'on');
  $('rig').hidden = !busy;
  me.lean = null;
  if (!busy) return rig.reset();
  const x = rig.step(st, dt, now, on('KeyA', 'ArrowLeft'), on('KeyD', 'ArrowRight'));
  if (st.act === 'tower') me.lean = x;
  $('rig').classList.toggle('beat', st.act === 'juggle');
  $('rigDot').style.left = `${50 + x * 50}%`;
}

// Kamera führen: Der Host bewegt sie, hier gehen nur die Tasten hinaus. Von Hand steht man dahinter und dreht sich mit
let steered = '', gripped = null;
function steer(op, turn, zoom, now) {
  const shoulder = view.field.by === myId, hand = op?.hand ? op.cam : null, looks = hand ?? (shoulder ? cameras.FIELD : null);
  if (looks !== gripped) {
    gripped = looks;
    $('finder').hidden = looks === null;
    $('finder').classList.toggle('free', shoulder);
    world.setFinder(looks === null ? null : $('finder').getBoundingClientRect());
    if (hand !== null) Object.assign(me, { yaw: world.camYaw(hand), pitch: 0, camYaw: world.camYaw(hand) });
  }
  for (const o of view.ops) if (o.turn || o.zoom) every(`servo${o.cam}`, 240, now, () => play('servo', STUDIO(L.CAMS[o.cam]), 0.5));
  if (shoulder) {
    $('finder').classList.toggle('good', cameras.framed(view));
    $('finder').classList.toggle('live', view.live === cameras.FIELD);
    $('finderName').textContent = view.live === cameras.FIELD ? 'Kamera 4, auf Sendung' : 'Kamera 4';
  }
  if (!op) return void (steered = '');
  if (hand !== null) {
    const yaw = world.camYaw(hand);
    me.yaw += yaw - me.camYaw;
    Object.assign(me, cameras.behind(hand, yaw), { camYaw: yaw });
    $('finder').classList.toggle('good', cameras.shows(hand, view.cams[hand], cameras.onScreen(view)));
    $('finder').classList.toggle('live', view.live === hand);
    $('finderName').textContent = view.live === hand ? `Kamera ${hand + 1}, auf Sendung` : `Kamera ${hand + 1}`;
  }
  const keys = `${turn} ${zoom}`;
  if (keys !== steered) { steered = keys; sendAct('steer', [turn, zoom]); }
}

// ---------- Hauptschleife ----------
let last = performance.now(), movedAt = 0, stepped = 0;
const local = {};
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (view?.phase === 'running') {
    watchSpeed(dt);
    const ahead = now - receivedAt;
    const s = Math.ceil(Math.max(0, (view.pre ? view.pre.left : showTime(view.rundown) - view.t) - ahead) / 1000);
    $('clock').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

    // Laufen: Geschwindigkeit federt weich auf den Zielwert
    const on = (...codes) => playing() && codes.some((c) => keys.has(c));
    let fx = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'), fz = on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp');
    // Sitzplatz: Der Host entscheidet, wer sitzt. Loslaufen oder Springen lässt aufstehen
    const chair = guestShow.onChair(view) === myId, desk = contest.deskOf(view, myId), sits = chair || view.seat === myId, op = cameras.opOf(view, myId), mark = onMark(view) === myId, table = standin.presenter(view) === myId, stays = sits || desk >= 0 || mark || table || !!op, place = placeOf(view, myId);
    if (place !== me.place) {
      const left = me.place;
      me.place = place;
      Object.assign(me, place === 'chair' ? { x: L.GUEST.x, z: L.GUEST.z + 0.17, yaw: Math.PI, pitch: 0, y: 0, vy: 0 } : place === 'desk' ? { ...L.DESKS[desk], yaw: Math.PI, pitch: -0.25, y: 0, vy: 0 } : place === 'table' ? { ...L.HOST, yaw: Math.PI, pitch: -0.05, y: 0, vy: 0 } : place === 'mark' ? { ...view.stage.spot, yaw: Math.PI, pitch: view.stage.kind === 'cooking' ? -0.35 : 0, y: 0, vy: 0 } : place ? { ...L.SEAT, yaw: 0, pitch: 0, y: 0, vy: 0 } : left === 'chair' ? L.GUEST_OUT : left === 'table' ? L.TABLE_OUT : left === 'desk' || left === 'mark' ? {} : L.SEAT_OUT);
      local.vx = local.vz = shove.x = shove.z = 0;
    }
    if (place === 'crowd' && (fx || fz || on('Space'))) every('stand', 400, now, () => sendAct('stand'));
    runRig(dt, now, on);
    steer(op, fx, -fz, now);
    if (stays) fx = fz = shove.x = shove.z = 0;
    me.low = !stays && me.y === 0 && on('KeyC');
    if (!stays && !me.low && me.y === 0 && on('Space')) me.vy = 3.33; // 0,5 m hoch, 0,6 s lang
    if (me.vy || me.y) { me.y = Math.max(0, me.y + me.vy * dt); me.vy = me.y ? me.vy - 11.1 * dt : 0; if (!me.y) play('land', null, 0.5); }
    me.eye += ((sits ? 1.2 : me.low ? 1.05 : 1.62) - me.eye) * (1 - Math.exp(-14 * dt));
    const length = Math.hypot(fx, fz) || 1, sin = Math.sin(me.yaw), cos = Math.cos(me.yaw), soft = 1 - Math.exp(-14 * dt);
    const boosted = (view.players.find((p) => p.id === myId)?.boost ?? 0) > view.t, mine = change.heldBy(view, myId), top = mine ? change.SPEED[mine.holders.length] : (boosted ? 5.8 : 4.3) * (me.low ? 0.5 : 1);
    $('boost').hidden = !boosted;
    fx /= length; fz /= length;
    local.vx = (local.vx ?? 0) + ((fx * cos + fz * sin) * top - (local.vx ?? 0)) * soft;
    local.vz = (local.vz ?? 0) + ((fz * cos - fx * sin) * top - (local.vz ?? 0)) * soft;
    if (Math.hypot(local.vx, local.vz) < 0.05) local.vx = local.vz = 0;
    const px = me.x, pz = me.z;
    // In kleinen Schritten, damit ein Schubser niemanden durch die Wand drückt
    const mx = (local.vx + shove.x) * dt, mz = (local.vz + shove.z) * dt, steps = stays ? 0 : Math.max(1, Math.ceil(Math.hypot(mx, mz) / 0.1));
    const boxes = (view.sets ?? []).filter((k) => k !== mine).map(L.setBox).concat([L.hostBox(view.host)], curtain.curtainBox(view)); // eine rollende Kulisse schiebt auch Stehende zur Seite
    const door = doors.openDoors(view);
    for (let i = 0; i < steps; i++) { me.x += mx / steps; me.z += mz / steps; L.collide(me, 0.3, boxes, door); }
    shove.x *= Math.exp(-8 * dt);
    shove.z *= Math.exp(-8 * dt);
    if (Math.hypot(shove.x, shove.z) < 0.1) shove.x = shove.z = 0;
    me.speed = dt ? Math.hypot(me.x - px, me.z - pz) / dt : 0;
    if (!me.y) me.stride += me.speed * dt * 0.62; // in der Luft zählt kein Schritt
    if (!me.y && Math.floor(me.stride) !== stepped) { stepped = Math.floor(me.stride); play('step', null, 0.35); }
    listen(me.x, me.z, me.yaw, L.roomOf(me.x, me.z));
    if (now - movedAt > STEP) { movedAt = now; sendMove({ x: me.x, z: me.z, yaw: me.yaw, pitch: me.pitch, y: me.y, low: me.low }); }

    const c = view.mishaps.find((m) => m.type === 'curse' && m.phase === 'on');
    me.curse = null;
    if (c) {
      const frozen = view.mishaps.some((m) => m.type === 'boss' && m.phase === 'on');
      const progress = Math.max(0, Math.min(1, 1 - (c.left - (frozen ? 0 : ahead)) / c.total));
      const [a, b, d] = c.sentence.map((t) => t.length), { start, width } = c;
      // Der Text läuft so schnell mit, wie er spricht. Ohne Aufnahme verteilt er sich gleichmäßig
      const line = curseLine(c), at = line && line.from + (progress - start) * c.total / 1000, part = (t, from, to) => Math.max(0, Math.min(1, (t - from) / (to - from)));
      const said = line ? a * part(at, 0, line.from) + b * part(at, line.from, line.to) + d * part(at, line.to, line.buffer.duration)
        : a * part(progress, 0, start) + b * part(progress, start, start + width) + d * part(progress, start + width, 1);
      me.curse = { id: c.id, sentence: c.sentence, start, width, progress, said };
    }
    ambience(now);
  }
  world.render(view, dt, me);
  if (view?.phase === 'running') {
    target = playing() ? findTarget() : null;
    me.target = target?.id;
    if (holding && holding.id !== target?.id) release();
    const done = holding ? (now - holding.since) / holding.time : 0;
    $('prompt').style.setProperty('--hold', Math.min(1, done));
    if (done >= 1) { sendAct(holding.id); release(); }
    $('prompt').classList.toggle('shown', !!target);
    $('crosshair').classList.toggle('on', !!target);
    $('pushKey').hidden = $('pushLabel').hidden = !target?.mate;
    if (target) $('promptText').textContent = target.hold ? `${target.label} (halten)` : target.label;
  }
}
world.resize();
requestAnimationFrame(frame);
loadAll('studio', [breathe().then(breathe)]); // die ersten Bilder ruckeln noch hinter dem Testbild
opened.then(() => {
  $('sheets').inert = false;
  $('loading').classList.add('gone');
  setTimeout(() => { $('loading').hidden = true; }, 500); // nur ausblenden: Nach dem Überspringen zählt der Balken noch weiter
  $('name').focus();
});
if (debug) Object.assign(window, { me, world, current: () => ({ view, target: target?.id }), THREE });
