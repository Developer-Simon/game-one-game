import * as THREE from 'three';
import { createGame } from './rules.js';
import { CURSES, LEVELS, MISHAPS, PROPS, tuning } from './mishaps.js';
import { allowed, COUNT, minutes, PLAN, RUBRICS, segmentAt, showTime } from './rundown.js';
import { MAX_LEVEL, suggestStufe, unlocked, UNLOCKS, maxRubrics } from './progress.js';
import * as L from './layout.js';
import { stepBody } from '../../core/movement.js';
import { EMOTES, VOICES } from '../../core/gestures/emotes.js';
import { editorLink, emoteButtons } from '../../core/lobby.js';
import { createRoom, joinRoom } from '../../core/net.js';
import { hostSession, joinSession, startClock } from '../../core/session.js';
import { createLooks } from '../../core/looks.js';
import { loadCharacter } from '../../core/character.js';
import { createWorld } from './world.js';
import { CLIPS, offAir, RUN } from './clip.js';
import * as guestShow from './guest.js';
import * as change from './change.js';
import * as curtain from './curtain.js';
import * as doors from './doors.js';
import { wishIndex } from './juggle.js';
import * as weather from './weather.js';
import * as contest from './contest.js';
import { card as spotCard } from './spot.js';
import { loadAll, onProgress } from './loading.js';
import { CLIP } from './music.js';
import { aimMouth, beat, bleep, getMemeVolume, getMusic, getVolume, hush, hushMemes, playMeme, setMemeVolume, lineOf, listen, loadSounds, LOBBY, play, rewind, say, setMusic, setMusicVolume, setRush, setVolume, shout, unlock } from './sounds.js';
import { createRig } from './rig.js';
import * as cameras from './cameras.js';
import * as carry from './carry.js';
import * as cooking from './cooking.js';
import * as shopping from './shopping.js';
import { card as actorCard, onMark } from './actor.js';
import * as standin from './standin.js';
import * as outside from './outside.js';
import * as sandbox from './sandbox.js';
import * as preshow from './preshow.js';
import * as rehearsal from './rehearsal.js';
import * as adbreak from './adbreak.js';
import { preview } from './preview.js';
import { render } from './paper.js';
import { green, LEAD as FAN_LEAD, leads as leadsFan, SHOW } from './fan.js';
import { DUCK_PRESS, progress } from './punch.js';
import { lateText, overdue, tasks } from './overtime.js';
import { createSoundboard } from '../../core/soundboard/ui.js';
import { createControls } from '../../core/controls.js';
import { createCards, createToast, floatIcon } from '../../core/hud.js';
import { createUse, pickMate, pickTarget } from '../../core/interact.js';
import { createReactions } from '../../core/soundboard/reactions.js';
import { backup, memes } from '../../core/soundboard/memes.js';
import { createCareer } from './career.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
const toast = createToast($('toast'));
const showCards = createCards($('hints'));
const said = (icon) => floatIcon($('said'), icon);
const POSTS = {
  control: ['Regie', 'Im Regieraum (links hinten): Schalte immer auf die Kamera, in die der Moderator schaut.'],
  booth: ['Ton', 'In der Tonkabine (links vorn): Halte den Pegel im grünen Bereich und piepe Flüche weg.'],
  crowd: ['Studio', 'Im Studio: Zieh am roten Hebel, bevor das Publikum einschläft, und halte die Studiotür zu.'],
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
const offerSkip = setTimeout(() => { $('skip').hidden = $('reloadHint').hidden = false; }, 12_000); // bei langsamer Leitung: der Rest lädt im Hintergrund weiter
const breathe = () => new Promise((r) => setTimeout(r, 40)); // lässt den Browser zwischendurch zeichnen

loadSounds();
await breathe();
const looks = createLooks();
let world;
try { world = createWorld($('view'), { looks }); } catch (e) {
  $('loadText').textContent = 'Das Studio lässt sich nicht aufbauen. Das Spiel braucht einen aktuellen Browser mit WebGL.';
  broken = true;
  clearTimeout(offerSkip);
  $('skip').hidden = true;
  $('reloadHint').hidden = false;
  throw e;
}
const room = location.hash.slice(1);
let isHost = false, guest = null, view = null, receivedAt = 0, myId = null;
let chooseLevel = () => {}, choosePlan = () => {}, chooseComplexity = () => {}, afterShow = () => {}, sendAct = () => {}, sendMove = () => {};
const soundboard = createSoundboard({
  send: (id) => (id.startsWith('emote:') ? emote(Number(id.slice(6))) : sendAct('board', id)),
  preview: async (id) => { unlock(); const buffer = memes.get(id) ?? await backup(id, view?.players.find((p) => p.id === myId)?.voice ?? (Number(localStorage.getItem('voice')) || 0)); if (buffer) playMeme('preview', buffer, null); },
  volume: getMemeVolume, setVolume: setMemeVolume,
});
const me = { x: 5, z: 2, yaw: 0, pitch: 0, speed: 0, stride: 0, lobby: true, id: null, curse: null, y: 0, vy: 0, low: false, eye: 1.62, place: null, vx: 0, vz: 0, shove: { x: 0, z: 0 } };
const mouse = { dx: 0, dy: 0, wheel: 0 }; // was die Maus seit dem letzten Bild für die geführte Kamera getan hat
const controls = createControls({
  canvas: $('view'), me, debug, soundboard,
  running: () => view?.phase === 'running', playing: () => playing(), sensitivity: () => sensitivity,
  onUse: (isDown) => (isDown ? press() : release()),
  onLook: (dx, dy) => { if (!cameras.opOf(view, myId)) return false; mouse.dx += dx; mouse.dy += dy; return true; }, // wer eine Kamera führt, schwenkt sie mit der Maus
  onKey: (code, e) => {
    if (testing && code === 'Tab') { e.preventDefault(); if (!e.repeat) { controls.clear(); release(); switchRole(e.shiftKey ? -1 : 1); } return true; }
    if (e.repeat) return false;
    if (!$('rig').hidden && view.stage?.act === 'juggle' && /^(KeyA|KeyD|ArrowLeft|ArrowRight)$/.test(code)) play(rig.key(/A$|Left$/.test(code) ? -1 : 1) ? 'five' : 'land', null, 0.5);
    if (code === 'KeyF' && target?.mate) sendAct('push', target.mate);
    if (/^(Digit|Numpad)[1-6]$/.test(code)) { const op = cameras.opOf(view, myId), i = code.at(-1) - 1; if (!op || op.hand) emote(i); else if (L.CAMS[i]) { play('click'); sendAct(`pick${i}`); } } // am Joystick wählen die Ziffern die Kamera
    return false;
  },
  onBoardTap: () => $('emotes').classList.toggle('open'),
  onLockChange: () => showSheets(),
});

// ---------- Beitreten ----------
const setMessage = (text) => { $('message').textContent = text; };
$('name').value = localStorage.getItem('name') ?? '';
const career = createCareer({ testing });
const showLevel = () => { $('level').textContent = `Dein Level: ${career.profile().level}`; };
showLevel();
editorLink($('toEditor'), $('name'));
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
  const look = loadCharacter();
  if (guest) guest.join(name, look, career.profile());
  else if (room && !testing) joinGame(name, look);
  else hostGame(name, look);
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

function hostGame(name, look) {
  isHost = true;
  if (testing) return testRoom(name);
  const game = createGame(Math.random, { pre: true });
  game.join('host', name, career.profile());
  const session = hostSession({
    game,
    looks,
    look,
    open: (h) => createRoom(ROOM_PREFIX, h),
    onView: receive,
    onReady: (code) => { $('link').value = `${location.href.split('#')[0]}#${code}`; setMessage(''); session.publish(); },
    onError,
  });
  sendAct = session.act;
  sendMove = session.move;
  game.setDifficulty(localStorage.getItem('difficulty'));
  chooseLevel = (level) => { game.setDifficulty(level); localStorage.setItem('difficulty', level); session.publish(); };
  // Die Stufe nach den letzten beiden Sendungen, nur im Spiel und nicht in localStorage
  const pickStufe = () => { const st = suggestStufe(career.history()); if (st) game.setDifficulty(st.level); };
  pickStufe();
  afterShow = () => { pickStufe(); session.publish(); };
  chooseComplexity = (n) => { game.setComplexity(n); session.publish(); };
  $('start').onclick = $('again').onclick = () => { game.start(); session.publish(); controls.lock(); };
  $('toLobby').onclick = () => { game.toLobby(); session.publish(); };
  try { game.setPlan(JSON.parse(localStorage.getItem('plan'))); } catch { /* unlesbar, dann eben alles zufällig */ }
  choosePlan = (plan) => { game.setPlan(plan); localStorage.setItem('plan', JSON.stringify(game.s.plan)); session.publish(); };
  // Takt aus einem Worker, damit er auch läuft, wenn der Tab im Hintergrund ist
  startClock(STEP / 2, (dt) => session.step(dt));
  addEventListener('beforeunload', (e) => { if (game.s.players.length > 1) e.preventDefault(); });
  if (debug) window.game = game;
}

// Testraum: allein, ohne Netz. Man spielt jeden aus der Crew selbst und wechselt mit Tab
let switchRole = () => {};
function testRoom(name) {
  const game = createGame(Math.random, { events: false, standins: true });
  const crew = Math.max(1, Math.min(8, Math.round(Number(query.get('sandbox'))) || 4)), calm = $('calm');
  let who = sandbox.ME;
  looks.set(sandbox.ME, loadCharacter());
  game.join(who, name);
  for (const mate of sandbox.MATES.slice(0, crew - 1)) game.join(mate, mate);
  game.setDifficulty('normal');
  const broadcast = () => receive(game.view(), who);
  sendAct = (what, value) => { game.act(who, what, value); sandbox.together(game, what); broadcast(); };
  sendMove = (m) => game.move(who, m);
  $('toLobby').onclick = () => { game.toLobby(); broadcast(); };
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
    box.lastChild.append(el('button', { type: 'button', onclick: () => { go(scene); controls.lock(); } }, scene.name));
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

function joinGame(name, look) {
  const session = joinSession({
    looks,
    open: (h) => joinRoom(ROOM_PREFIX, room, h),
    onReady: (s) => { guest = s; s.join(name, look, career.profile()); },
    onView: (v, id) => { setMessage(''); receive(v, id); },
    onFull: () => { setMessage('Die Sendung läuft schon oder die Crew ist voll. Versuch es nach der Runde noch mal.'); $('go').disabled = false; },
    onLeave: () => { guest = view = null; me.lobby = true; hush(); hushMemes(); soundboard.cancel(); setMusic(null); document.exitPointerLock?.(); $('go').disabled = false; setMessage('Der Host ist weg. Die Sendung ist vorbei.'); showSheets(); },
    onError,
  });
  sendAct = session.act;
  sendMove = session.move;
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
    drawBar(shown(v));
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
    if (mine && v.newspaper?.xp) { const profile = career.record(v.newspaper); if (profile) setTimeout(() => sendAct('profile', profile)); }
    if (isHost) setTimeout(afterShow); // nach dem Speichern der Sendung
  }
  if (v.phase === 'lobby') { listen(0, 0, 0, 'studio'); setMusic(LOBBY); }
  if (v.phase !== before || v.phase !== 'running') { renderSheets(mine); showSheets(); }
  if (v.phase === 'running') renderHud();
  for (const e of v.social) if (e.id > socialSeen) { socialSeen = e.id; socialEvent(e); }
}

function showSheets() {
  const phase = view?.phase;
  const which = !view ? 'home' : phase === 'lobby' ? 'lobby' : phase === 'over' ? 'over' : controls.locked() || debug ? null : 'pause';
  if (which === 'home') showLevel(); // nach einer Sendung ist das Level ein anderes
  for (const s of $('sheets').querySelectorAll('.sheet')) s.hidden = s.id !== which;
  if (!['lobby', 'over'].includes(which)) openPlan(false);
  $('hud').hidden = phase !== 'running' || which === 'pause';
}

let shownPaper = null; // das Kreisblatt wird je neuem Ergebnis einmal gebaut

function renderSheets(mine) {
  $('crew').replaceChildren(...view.players.map((p) => {
    const dot = el('i');
    dot.style.background = p.color;
    return el('li', {}, dot, el('span', {}, p.name + (p.level ? ` · Level ${p.level}` : '') + (p.id === myId ? ' (du)' : '')), el('span', {}, p.posts.map((o) => POSTS[o][0]).join(' und ')));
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
    const st = isHost && !testing ? suggestStufe(career.history()) : null, hint = box.parentElement.querySelector('.stufeHint');
    hint.hidden = !st;
    hint.textContent = st ? `Vorgeschlagen: ${LEVELS[st.level].name}, ${st.reason}` : '';
  }
  renderTabs();
  renderComplexity();
  renderPlan();
  const n = view.newspaper;
  if (n) {
    if (JSON.stringify(n) !== shownPaper) { shownPaper = JSON.stringify(n); render($('review'), n, $('xp')); } // Gäste bekommen bei jeder Ansicht ein neues Objekt
    career.renderXp($('xp'));
    $('again').hidden = !isHost;
    $('toLobby').hidden = !isHost;
    $('wait').hidden = isHost;
  }
}

// ---------- Komplexität ----------
// Lobby und Kreisblatt haben je eine Zeile. Ohne Vorschlag (Testraum) ist sie ausgeblendet
function renderComplexity() {
  const sug = view.suggestion, cap = Math.min(view.players[0]?.level ?? MAX_LEVEL, MAX_LEVEL);
  for (const box of document.querySelectorAll('.complex')) {
    box.hidden = !sug;
    if (!sug) continue;
    box.querySelector('output').textContent = `Level ${view.complexity}`;
    box.querySelector('.less').disabled = !isHost || view.complexity <= 1;
    box.querySelector('.more').disabled = !isHost || view.complexity >= cap;
    box.querySelector('.suggest').textContent = `Vorschlag: ${sug.value}, ${sug.reason}`;
  }
}
for (const box of document.querySelectorAll('.complex')) {
  box.querySelector('.less').onclick = () => chooseComplexity(view.complexity - 1);
  box.querySelector('.more').onclick = () => chooseComplexity(view.complexity + 1);
}

// ---------- Reiter der Lobby ----------
// Die Sendung stellt nur der Host ein, Gäste sehen ohne Reiter nur die Crew
const tabs = [...$('tabs').children];
let tab = 'paneCrew';
function renderTabs() {
  $('tabs').hidden = !isHost;
  if (!isHost) tab = 'paneCrew';
  for (const b of tabs) {
    const on = b.getAttribute('aria-controls') === tab;
    b.setAttribute('aria-selected', on);
    b.tabIndex = on ? 0 : -1;
    $(b.getAttribute('aria-controls')).hidden = !on;
  }
}
const pickTab = (b) => { tab = b.getAttribute('aria-controls'); if (tab !== 'paneShow') openPlan(false); renderTabs(); };
for (const [i, b] of tabs.entries()) {
  b.onclick = () => pickTab(b);
  b.onkeydown = (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.code];
    if (!step) return;
    const next = tabs.at((i + step) % tabs.length);
    pickTab(next); next.focus();
  };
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
  const input = el('input', { type: 'checkbox', onchange: () => { const off = view.plan[list].filter((x) => x !== id); choosePlan({ ...view.plan, [list]: input.checked ? off : [...off, id] }); } });
  input.setAttribute('role', 'switch');
  const hint = el('small');
  switches.push({ list, id, key: list === 'acts' ? `act:${id}` : id, input, hint, note });
  $('planList').append(el('li', { className: list === 'acts' ? 'sub' : '' }, el('label', {}, el('span', {}, name, hint), input)));
};
for (const [id, r] of Object.entries(RUBRICS)) {
  if (!r.slot) continue;
  addSwitch('off', id, r.name, (n) => (n < (r.min ?? 1) ? `ab ${r.min} Leuten` : id === 'guest' && n < 3 ? 'Auftritte ab 3 Leuten, bis dahin kommt Frau Krawuttke' : ''));
  if (id === 'guest') for (const [act, name] of Object.entries(guestShow.ACT_NAMES)) addSwitch('acts', act, name, () => '');
}
const lengths = [...document.querySelectorAll('.length')];
for (const box of lengths) {
  const input = box.querySelector('input');
  Object.assign(input, { ...COUNT, step: 1, oninput: () => choosePlan({ ...view.plan, count: input.valueAsNumber }) });
}
$('planAll').onclick = () => choosePlan({ ...PLAN, count: view.plan.count, pre: view.plan.pre });
$('pre').onchange = () => choosePlan({ ...view.plan, pre: $('pre').checked });

function renderPlan() {
  const { plan } = view, people = view.players.length, can = (key) => unlocked(key, view.complexity);
  const level = view.players[0]?.level ?? MAX_LEVEL, longest = maxRubrics(level), count = Math.min(plan.count, longest);
  const open = allowed(plan, people, can), names = open.map((id) => RUBRICS[id].name);
  const time = minutes({ ...plan, count }, people, view.difficulty, can), all = !plan.off.length && !plan.acts.length;
  const what = all ? 'alles zufällig' : !plan.off.length ? 'Auftritte ausgewählt' : names.length < 3 ? names.join(' und ') : `${names.length} Rubriken zur Wahl`;
  for (const b of planRows) b.querySelector('span').textContent = `Regieplan: ${what}`;
  const text = `rund ${time} Minuten, ${count} Rubriken`;
  for (const box of lengths) {
    box.hidden = false;
    const input = box.querySelector('input');
    input.max = longest; input.value = count; input.disabled = !isHost || longest === COUNT.min;
    input.setAttribute('aria-valuetext', text);
    box.querySelector('output').textContent = text;
    box.querySelector('.note').textContent = longest < COUNT.max ? `Länger geht es ab Level ${level + 1}` : '';
  }
  // Ist keine freigeschaltete Rubrik an, spielt allowed() trotzdem alle: dann zeigen die Schalter alle an (nur Anzeige, der Plan bleibt)
  const unlockedOff = switches.filter((x) => x.list === 'off' && unlocked(x.key, view.complexity));
  const fallback = unlockedOff.length > 0 && unlockedOff.every((x) => plan.off.includes(x.id));
  const onNow = (x) => unlocked(x.key, view.complexity) && ((fallback && x.list === 'off') || !plan[x.list].includes(x.id));
  for (const x of switches) {
    const { list, id, key, input, hint, note } = x;
    const locked = !unlocked(key, view.complexity), on = onNow(x);
    const openOn = switches.filter((y) => y.list === list && onNow(y)).length;
    input.checked = on;
    input.disabled = !isHost || locked || (on && openOn === 1); // eine bleibt immer übrig, gezählt werden nur die freigeschalteten
    hint.textContent = locked ? `ab Level ${UNLOCKS[key]}` : note(people);
    if (list === 'acts') input.closest('li').hidden = plan.off.includes('guest');
  }
  $('pre').disabled = !isHost;
  $('pre').checked = plan.pre;
  $('planAll').hidden = !isHost;
  $('planAll').disabled = all;
  $('planNote').hidden = isHost;
}

// Die Leiste zeigt die echte Sendung, auch während eine Probe läuft
const shown = (v) => v.pre?.rundown ?? v.rundown;

// Die Leiste mit den Rubriken der ausgelosten Sendung
function drawBar(rundown) {
  $('rundown').replaceChildren(...rundown.map((g) => {
    const li = el('li', { title: RUBRICS[g.id].name }, el('div', {}, el('i')));
    li.style.flex = g.until - g.from;
    return li;
  }));
}

let socialSeen = 0, laughs = 0, newsSeen = 0, segmentSeen = null;

const RESULT_SOUNDS = { 'goat-bad': 'burp', 'parcel-bad': 'ring', 'sneeze-good': 'sneeze', 'sneeze-bad': 'sneeze', 'applause-good': 'ovation', 'blackout-good': 'powerup', 'shop-good': 'kasse', 'show-good': 'cheer', 'spot-good': 'cheer', 'change-good': 'lock', 'weather-good': 'cheer', 'quiz-good': 'cheer', 'street-good': 'cheer', 'cook-good': 'plop', 'taste-good': 'cheer', 'taste-bad': 'gasp' };
function renderHud() {
  const v = view;
  $('rating').textContent = `${Math.round(v.rating)} %`;
  $('ratingBar').style.transform = `scaleX(${v.rating / 100})`;
  $('ratingBar').style.background = v.rating < 25 ? '#ff5a72' : v.rating < 45 ? '#ffc23d' : '#6fe39a';
  for (const li of $('trouble').children) li.classList.toggle('bad', v.trouble[li.dataset.key]);
  const part = segmentAt(v.rundown, v.t), now = part.n;
  $('segment').textContent = v.pre?.probe ? `Probe: ${rehearsal.titleOf(v.pre.probe)}` : v.pre ? 'Vorlauf' : adbreak.onBreak(v) ? 'Werbepause' : part.name;
  const next = preview(v);
  $('next').hidden = !next;
  $('next').classList.toggle('soon', !!next?.soon);
  if (next && $('nextName').textContent !== next.text) {
    $('nextName').textContent = next.text;
    $('next').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' }); // nur Überblenden, das geht auch bei reduzierter Bewegung
  }
  const clock = Object.fromEntries(tasks(v).map((t) => [t.key, t.left])), late = overdue(v).length > 0; // jede Uhr, die gerade läuft
  const rundown = shown(v);
  [...$('rundown').children].forEach((li, i) => {
    const { from, until } = rundown[i];
    li.classList.toggle('now', i === now);
    li.classList.toggle('late', i === now && late);
    li.style.flex = until - from; // ein schneller Umbau verkürzt die Sendung
    li.querySelector('i').style.transform = `scaleX(${Math.max(0, Math.min(1, (v.t - from) / (until - from)))})`;
  });
  if (!v.pre && segmentSeen !== now && now >= 0) {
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
    if (e.item) { punch = { pool: e.type === 'prop' && !e.good ? 'noProp' : e.item, good: e.good, i: e.type === 'prop' && e.good ? v.handed?.i : undefined }; pauseTalk(400); }
    if (e.type === 'curse' && e.good && performance.now() - beepedAt > 1500) { play('beep', { x: v.host.x, z: v.host.z, room: 'studio' }); bleep(); } // ein Kollege hat gepiept
    if (!special || !e.good) setTimeout(() => play(e.good ? 'good' : 'bad'), special ? 700 : 0);
    if (!e.good && e.type !== 'silly') play('gasp', AUDIENCE, 1.2);
  }

  if (v.laughs > laughs) { laughs = v.laughs; play('laugh', AUDIENCE, 1.6); }

  // Hilfe hängt vom Raum ab: Was man nicht sieht, müssen die anderen sagen
  const here = L.roomOf(me.x, me.z), cards = [];
  for (const m of v.mishaps) {
    const def = MISHAPS[m.type], texts = m.phase === 'warn' ? def.omen ?? def.hints : def.hints;
    const mine = v.players.find((p) => p.id === myId)?.item;
    const text = m.type === 'fire' && m.phase === 'on' && mine === 'extinguisher' ? 'Du hast den Feuerlöscher. Ab zum Herd!'
      : m.type === 'prop' && mine && mine !== 'extinguisher' ? 'Bring es dem Moderator auf die Bühne!'
      : m.type === 'goat' && m.holder === myId ? 'Du hast die Ziege. Bring sie zur braunen Tür!'
      : texts.all ?? texts[here];
    if (m.novel) cards.push({ key: 'new' + m.id, text: def.intro }); // eine neue Panne erklärt sich zuerst
    if (text) cards.push({ key: `${m.id}${m.phase}`, clock: m.id, text, kind: `${m.phase === 'warn' ? 'omen' : ''} ${m.type === 'boss' && m.phase === 'on' ? 'freeze' : ''}`, bar: m.type === 'goat' && m.phase === 'on' ? 1 - m.eaten : m.left / m.total });
  }
  if (v.speaker === 'guest' && here === 'control') { const on = cameras.shooting(v, 'guest')[0]; if (on !== undefined) cards.push({ key: 'guest', text: `Der Studiogast redet. Schalte auf Kamera ${on + 1}!` }); }
  const st = v.stage, held = v.players.find((p) => p.id === myId)?.item, bar = st?.total ? Math.max(0, st.left / st.total) : undefined;
  // Jede Karte hängt an ihrer Uhr: Ist die Uhr abgelaufen, steht die Überziehung auf der Karte
  for (const [c, clock] of [[standin.card(v, myId, here), 'standin'], [outside.card(v, myId, here), 'stage'], [cameras.card(v, myId, here), null], [carry.card(v, myId, here), null], [curtain.card(v, myId, here), null], [change.card(v, myId, here), 'change'], [actorCard(v, myId), 'stage'], [cooking.card(v, myId, here), 'stage'], [shopping.card(v, myId, here), 'stage'], [weather.card(v, myId, here), 'stage'], [contest.card(v, myId, here), 'stage'], [spotCard(v, myId), null], [guestShow.card(v, myId, here), 'stage']]) if (c) cards.unshift({ ...c, clock });
  const shot = v.players.find((p) => p.id === myId)?.shot ?? 0;
  $('edge').style.opacity = v.spot?.who === myId ? 1 : Math.min(1, shot / LEVELS[v.difficulty].caught);
  // Im Testraum hört man auch, was Regie und Ton sagen würden
  if (testing) for (const [room, title] of [['control', 'Regie'], ['booth', 'Ton']]) {
    const mate = v.players.findLast((p) => p.id !== myId && ![st?.who, st?.rep, st?.op, v.standin?.who].flat().includes(p.id));
    if (room === here || !mate) continue;
    for (const f of [standin, outside, cooking, shopping, weather, contest, guestShow]) { const c = f.card(v, mate.id, room); if (c && !cards.some((x) => x.text === c.text)) cards.push({ key: room + c.key, text: `${title}: ${c.text}` }); }
  }
  if (st?.kind === 'clip' && st.phase !== 'back') {
    const control = here === 'control';
    cards.push({ key: `clip${st.phase}`, bar, clock: 'stage', kind: st.phase === 'black' ? 'freeze' : '', text: {
      wait: control ? 'Film ab! Drück den mittleren Knopf rechts an der Wand.' : 'Gleich kommt ein Einspieler. Die Regie muss den Film starten!',
      run: control ? 'Der Film läuft. Schalte zurück ins Studio, sobald er endet!' : 'Ihr seid nicht auf Sendung. Schnell aufräumen!',
      over: control ? 'Jetzt zurück ins Studio! Mittlerer Knopf an der Wand!' : 'Der Film ist aus. Die Regie muss zurückschalten!',
      black: control ? 'Schwarzbild! Mittlerer Knopf an der Wand!' : 'Schwarzbild! Die Regie muss zurückschalten!',
    }[st.phase] });
  }
  const door = doors.card(v, myId);
  if (door) cards.push(door);
  cards.unshift(...adbreak.cards(v, myId, here)); // die Werbepause steht oben
  if (v.pre && !v.pre.probe) { // vor der Sendung zählt nur die Absprache
    const jobs = v.players.find((p) => p.id === myId)?.posts ?? [];
    cards.splice(0, cards.length, ...preshow.cards(v, myId, `Deine Aufgabe: ${jobs.map((o) => POSTS[o][0]).join(' und ')}. ${jobs.map((o) => POSTS[o][1]).join(' ')}`));
  }
  if (v.pre?.probe) { // in einer Probe ohne Uhr: die Bühnenkarten bleiben, aber ohne Balken
    for (const c of cards) delete c.bar;
    cards.unshift(...rehearsal.cards(v));
  }
  const lateTexts = new Set();
  for (const c of cards) if (c.bar !== undefined && c.clock && clock[c.clock] < 0) { c.text += ` ${lateText(clock[c.clock])}`; lateTexts.add(c.text); }
  showCards(cards);
  // Bestehende Karten behalten ihr Element, also die Klasse nachziehen
  for (const li of $('hints').children) li.classList.toggle('late', lateTexts.has(li.firstChild.textContent));
}

// ---------- Miteinander ----------
const socialEvent = createReactions({
  view: () => view, myId: () => myId, say: said, toast,
  gesture: (id, kind, more) => world.gesture(id, kind, more),
  place: (p) => ({ x: p.x, z: p.z, room: L.roomOf(p.x, p.z) }),
  lobby: () => view.phase !== 'running',
  shove: (x, z) => { me.shove.x += x; me.shove.z += z; },
});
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
emoteButtons($('lobbyEmotes'), emote);

// ---------- Steuerung ----------
// Tasten, Maus und Mauszeiger liegen in core/controls.js; hier steht, was die Tasten im Studio bedeuten
$('resume').onclick = controls.lock;
const playing = () => view?.phase === 'running' && (controls.locked() || debug);
let sensitivity = Number(localStorage.getItem('sensitivity') ?? 100);
addEventListener('wheel', (e) => {
  if (!playing() || !e.deltaY) return;
  if (cameras.opOf(view, myId)) mouse.wheel -= Math.max(-1, Math.min(1, e.deltaY / 100));
  else if (view.field.by === myId) sendAct('zoom', -Math.sign(e.deltaY)); // Kamera 4 auf der Schulter
}, { passive: true });
addEventListener('resize', () => { if (gripped !== null) world.setFinder($('finder').getBoundingClientRect()); });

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
let target = null;
const forward = new THREE.Vector3();

// Superfan im Griff: wann der Ring in der Mitte steht, rechnet dieser Rechner. So zählt ein Treffer auch bei langsamer Leitung
let ring = null, hits = 0;
function fanRing(now) {
  const m = view.mishaps.find((x) => x.type === 'fan' && x.phase === 'on' && leadsFan(x, myId));
  if (!m) { hits = 0; ring = null; $('ring').hidden = true; return; }
  if (m.hits > hits) { play('hold', null, 0.6); $('ring').animate?.([{ filter: 'brightness(2)' }, { filter: 'none' }], 250); }
  hits = m.hits;
  if (view.ad || !m.ring || view.mishaps.some((x) => x.type === 'boss' && x.phase === 'on')) ring = null;
  else if (ring?.n !== m.ring.n || ring.id !== m.id || m.ring.left > SHOW) ring = { id: m.id, n: m.ring.n, due: receivedAt + m.ring.left };
  const off = ring && now - ring.due, zone = green(view);
  const seen = !!ring && off > -SHOW && off < zone / 2 + 120;
  $('ring').hidden = !seen;
  if (!seen) return;
  const size = (ms) => 2 * Math.max(0.2, 2.6 - 3.9 * ms / SHOW); // Durchmesser in rem
  $('ring').style.setProperty('--now', `${size(off)}rem`);
  $('ring').style.setProperty('--outer', `${size(-zone / 2)}rem`);
  $('ring').style.setProperty('--inner', `${size(zone / 2)}rem`);
  $('ring').classList.toggle('good', Math.abs(off) <= zone / 2);
  $('ring').classList.toggle('missed', m.ring.missed.includes(myId));
}
const ringTiming = () => (ring && !$('ring').hidden ? Math.round(performance.now() - ring.due) : null);

function findTarget() {
  forward.set(-Math.sin(me.yaw) * Math.cos(me.pitch), Math.sin(me.pitch), -Math.cos(me.yaw) * Math.cos(me.pitch));
  if (change.heldBy(view, myId)) return { id: 'letgo', label: 'Loslassen' };
  if (cameras.opOf(view, myId)) return { id: 'drop', label: 'Loslassen' };
  const held = view.mishaps.find((m) => m.type === 'fan' && m.phase === 'on' && leadsFan(m, myId));
  if (held) return { id: 'fan', label: held.holders.length > 1 ? 'Ihr habt ihn zu zweit' : 'Festhalten, wenn der Ring im grünen Bereich ist' }; // wer ihn führt, hat keine Hand frei
  const look = { eye: world.camera.position, forward, here: L.roomOf(me.x, me.z), roomOf: L.roomOf };
  const best = pickTarget(world.targets(view, me), look);
  if (best) return best;
  if (outside.canTurn(view, myId)) return { id: 'turn', label: view.stage.mic === 'self' ? 'Mikro hinhalten' : 'Mikro zu dir' };
  if (view.mishaps.some((m) => m.type === 'applause')) return { id: 'clap', label: 'Klatschen' };
  // Mitspieler nur, wenn nichts Wichtigeres im Blick ist
  return pickMate(view.players, { ...look, me: { id: myId, x: me.x, z: me.z, item: view.players.find((p) => p.id === myId)?.item }, time: view.t });
}

const PRESS_SOUNDS = { cut: 'click', quieter: 'click', louder: 'click', lever: 'lever', beep: 'beep', cable: 'snip', clap: 'clap', goat: 'goat', extinguisher: 'pickup', fire: 'spray', cam: 'rattle', fuse: 'lever', prop: 'pickup', host: 'pickup', fan: 'click', coffee: 'coffee', laugh: 'click', grip: 'lock', stick: 'click', drop: 'lock', table: 'lock', mic: 'pickup', shoulder: 'lock', ask: 'click', turn: 'rustle', shoo: 'click', price: 'click', film: 'lever', sit: 'seat', undesk: 'seat', sign: 'pickup', chair: 'seat', read: 'click', hide: 'pickup', pull: 'pickup', stack: 'pickup', toss: 'toss', grab: 'lock', letgo: 'lock', sun: 'click', wind: 'lever', thunder: 'click', tool: 'pickup', pour: 'pickup', desk: 'seat', answer: 'buzzer', mark: 'seat', feed: 'pickup', throw: 'plop', stir: 'stir', cool: 'click', curtain: 'pickup', stow: 'pickup' };
const sound = (id) => play(id === 'prop0' ? 'quack' : PRESS_SOUNDS[id.replace(/\d/, '')]);
const use = createUse({
  onStart(t) {
    $('prompt').classList.add('down');
    if (t.id === 'full') return play('deny'); // Hände voll: nur die Absage, nichts wird geschickt
    if (t.mate) return;
    sound(t.tap ?? t.id); // mit tap klingt der Knopf wie die Tat, die er bei kurzem Drücken auslöst
    me.holding = !!t.hold;
  },
  onDone(t) {
    if (t.id === 'full') return;
    if (t.mate) return sendAct(t.act, t.mate);
    if (t.hold) return sendAct(t.id);
    world.press(t.id);
    if (t.id === 'beep') { beepedAt = performance.now(); bleep(); }
    sendAct(t.id, t.id === 'beep' ? me.curse?.progress ?? 0 : t.id === 'laugh' ? laughTiming() : t.id === 'fan' ? ringTiming() : t.value); // Timing lokal gemessen, damit Lag nicht stört
  },
  onEnd() { me.holding = false; $('prompt').classList.remove('down'); },
});
function press() { if (playing() && target) use.press(target, performance.now()); }
function release() { use.release(); }

// Wo jemand festsitzt: im Sessel, am Pult, an der Kulisse, am Tisch oder im Publikum
const placeOf = (v, id) => (guestShow.onChair(v) === id ? 'chair' : contest.deskOf(v, id) >= 0 ? 'desk' : onMark(v) === id ? 'mark' : standin.presenter(v) === id ? 'table' : v.seat === id ? 'crowd' : null);

// ---------- Umgebungsgeräusche ----------
const nextSound = {}, gossip = new Set();
const every = (name, ms, now, fn) => { if (now >= (nextSound[name] ?? 0)) { nextSound[name] = now + Math.max(ms, fn() || 0); } }; // Aufnahmen dürfen ausreden
const STUDIO = (p) => ({ ...p, room: 'studio' });
const AUDIENCE = { x: 5, z: 5.5, room: 'studio' };
// Das Publikum jubelt immer nur einmal zur gleichen Zeit, auch wenn es zwei Gründe hat
let cheeredAt = -Infinity, moodHeard = 0;
function cheer() { const now = performance.now(); if (now - cheeredAt < 4500) return; cheeredAt = now; play('cheer', AUDIENCE, 1.3); }
const rolled = {}; // wo eine Kulisse beim letzten Bild stand
let filmPhase = null; // damit Start und Schwarzbild nur einmal klingen
let adWas = false; // lief eben noch die Werbepause?
const REACH_START = 3000; // contest.js: so lange reicht der Gast ein Zeichen, bevor die Antwort fällt (REACH)
let screamed = '', squeezed = null; // der letzte Schrei des Superfans, wie weit die Pointe mit der Ente beim letzten Bild war
function ambience(now) {
  const find = (type) => view.mishaps.find((m) => m.type === type), here = L.roomOf(me.x, me.z);
  const goat = find('goat'), fire = find('fire'), parcel = find('parcel'), boss = find('boss');
  const once = (name, m, fn) => { if (nextSound[name] !== m.id) { nextSound[name] = m.id; fn(); } };
  const phase = view.stage?.kind === 'clip' ? view.stage.phase : null;
  if (phase !== filmPhase) { filmPhase = phase; if (phase === 'run') play('filmstart'); if (phase === 'black') play('static'); }
  const looks = boss?.phase === 'on', blackout = find('blackout'), fan = find('fan');
  // Während des Films läuft seine eigene Musik, beim Schwarzbild keine
  // Nach der Werbepause kommen Jingle und der Song des Abschnitts, in der Pause lacht nur das Lobby-Lied
  const adOn = adbreak.onBreak(view);
  if (adWas && !adOn && !view.pre) { play('jingle'); pauseTalk(2200); setMusic(segmentAt(view.rundown, view.t).song, 2.03); }
  adWas = adOn;
  setMusic(view.pre || adOn ? LOBBY : boss || blackout?.phase === 'on' ? null : offAir(view.stage) && view.stage.phase !== 'black' ? CLIP : segmentAt(view.rundown, view.t).song);
  setRush(blackout || boss ? 0 : [0, 0.35, 0.8, 1][Math.min(3, view.mishaps.length)]);
  if (goat) every('goat', goat.phase === 'warn' ? 1700 : 3400, now, () => play('goat', STUDIO(goat), 1.3));
  if (goat?.eaten > 0 && !goat.holder) every('munch', 900, now, () => play('munch', STUDIO(goat)));
  if (fire) every('fire', 400, now, () => play('crackle', STUDIO(L.STOVE), fire.phase === 'warn' ? 0.5 : 1.4));
  if (parcel) every('parcel', parcel.left < 8000 ? 250 : 500, now, () => play('tick', STUDIO(L.PARCEL_SPOTS[parcel.spot]), 1.5));
  if (find('sneeze')) every('sneeze', 1100, now, () => play('inhale', STUDIO(view.host), 1.8));
  const cst = view.stage?.kind === 'contest' ? view.stage : null; // die letzte Antwort hält der Gast kurz an: einmal einatmen pro Frage
  if (cst?.phase === 'ask' && cst.reach < REACH_START) once('reach', { id: cst.n }, () => play('inhale', STUDIO(view.host), 1.8));
  if (adbreak.onBreak(view)) every('adcrowd', 3000, now, () => play('murmur', AUDIENCE, 1.4)); // der Saal murmelt in der Pause
  if (boss?.phase === 'warn') every('boss', 620, now, () => play('bossStep', { ...L.EXIT, room: 'flur' }, 3.5));
  if (looks) { once('door', boss, () => play('door', STUDIO(L.EXIT), 1.3)); every('heart', 850, now, () => play('heartbeat')); }
  if (blackout?.phase === 'warn') once('flicker', blackout, () => play('flicker'));
  if (blackout?.phase === 'on') once('dark', blackout, () => play('powerdown'));
  if (fan?.phase === 'warn') every('fan', 4000, now, () => play('squeal', { ...L.EXIT, room: 'flur' }, 1.3));
  if (fan?.screams && screamed !== `${fan.id} ${fan.screams}`) { screamed = `${fan.id} ${fan.screams}`; play('squeal', STUDIO(fan), 1.3); } // wann er schreit, entscheidet der Host
  // Die Ente quakt, wenn der Moderator sie drückt
  const quack = view.handed?.item === 'duck' ? progress(view.handed, view.t + now - receivedAt) : null;
  if (quack !== null && squeezed !== null) for (const at of DUCK_PRESS) if (squeezed < at && quack >= at) play('quack', STUDIO(view.host));
  squeezed = quack;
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
  if (outside.doorOpen(view) || ['flur', 'street'].includes(here)) {
    every('street', 1900, now, () => play('street', here === 'street' ? null : { ...L.WAY_OUT, room: 'street' }, 0.8));
    if (view.stage?.bus && view.t < view.stage.bus.until) once('bus', { id: view.stage.bus.from }, () => play('bus', here === 'street' || here === 'booth' ? null : { ...L.WAY_OUT, room: 'street' }));
  }
  if (view.curtain && view.curtain.open !== rolled.curtain) { if (rolled.curtain !== undefined) play('curtain', STUDIO(L.CURTAIN)); rolled.curtain = view.curtain.open; }
  for (const k of view.sets ?? []) if (k.holders.length) { const was = rolled[k.id]; rolled[k.id] = { x: k.x, z: k.z }; if (was && L.distance(was, k) > 0.02) every(`roll${k.id}`, 330, now, () => play('roll', STUDIO(k))); }
  if (view.mood < 0.25 || find('applause')) every('snore', 2300, now, () => play('snore', AUDIENCE, 1.2));
  else if (view.mood < 0.5 && !looks) every('yawn', 3500, now, () => play('yawn', AUDIENCE, 1.2)); // gleich schlafen sie ein
  // Getuschelt wird, wenn etwas passiert, das der Saal mitbekommt
  for (const m of view.mishaps) if (m.phase === 'on' && !['boss', 'camera', 'applause'].includes(m.type) && !gossip.has(m.id)) { gossip.add(m.id); if (!looks) play('murmur', AUDIENCE, 1.4); }
  if (L.roars(moodHeard, view.mood)) cheer();
  moodHeard = view.mood;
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
  const boss = find('boss'), dark = find('blackout')?.phase === 'on';
  // Den Chef begrüßt er noch, danach schweigt er
  if (boss?.phase === 'on' && !view.pre && !view.standin && !offAir(view.stage) && !adbreak.onBreak(view)) {
    if (remarked.has(boss.id)) return;
    remarked.add(boss.id);
    hush();
    const line = next('hostBoss');
    spoken.hostBoss = (spoken.hostBoss ?? 0) + 1;
    aimMouth(STUDIO(view.host), 1);
    return void (line ? say(line, STUDIO(view.host), 1) : play('phrase', STUDIO(view.host), 1));
  }
  // Wer draußen dreht, hat das Studio im Ohr und hört es nicht durch die Wand
  const curse = find('curse'), guest = view.speaker === 'guest' && !view.pre && !curse && !punch && !dark, at = view.stage?.kind === 'outside' && L.roomOf(me.x, me.z) === 'street' ? null : STUDIO(guest ? L.GUEST : view.host), loud = 0.85 + view.level * 0.65;
  if (silent || find('sneeze') || adbreak.onBreak(view)) return hush(); // in der Werbepause redet der Moderator nicht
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
  // Stromausfall mitten im Gespräch mit Frau Krawuttke: beide brechen ab, er sagt etwas dazu, nach dem Licht setzt der Beitrag neu an
  const chatting = view.lady && segmentAt(view.rundown, view.t)?.guest;
  if (dark && chatting && !turn.dark) { turn.dark = true; pauseTalk(500); }
  if (!dark && turn.dark) { turn.dark = turn.said = false; turn.since = now; pauseTalk(800); }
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
  if (part?.guest && view.lady && !punch && !dark && !turn.said) {
    turn.said = true;
    const line = turn.n < size && lineOf(guest ? 'guest' : 'hostTalk', view.lady.talk * size + turn.n);
    if (line && now - turn.since < 5000 && view.t + line.buffer.duration * 1000 < part.until) { nextSound.talk = now + hostSays(say(line, at, loud), guest) + 300; return; }
  }
  const remark = !guest && !punch && view.mishaps.find((m) => REMARKS[m.type] && m.phase === 'on' && !remarked.has(m.id));
  const pool = punch ? punch.pool : guest ? 'guest' : remark ? REMARKS[remark.type] : spoken.hostHello ? part.lines : 'hostHello';
  if (dark && chatting && !remark) return; // sonst bleibt es still, bis das Licht da ist
  const line = punch?.i !== undefined ? lineOf(pool, punch.i) : next(pool, pool === 'hostHello' ? view.round : undefined); // zur Geste gehört genau dieser Satz
  if (part?.guest && view.lady && !punch && !(dark && remark) && line && (turn.n < 3 || view.t + line.buffer.duration * 1000 > part.until)) return; // erst nach dem Gespräch ist Platz für anderes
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

// Kamera führen: Der Host entscheidet. Damit es trotzdem flüssig wirkt, läuft die geführte Kamera hier nach derselben Rechnung mit
const AIM_STEP = 1000 / 12, SETTLED = 600; // so oft geht das Ziel der Maus hinaus, und so lange nach der letzten Bewegung gilt wieder der Host
let led = null, gripped = null;
function predict(op, turn, zoom, home, now, dt) {
  const real = view.cams[op.cam], { dx, dy, wheel } = mouse;
  Object.assign(mouse, { dx: 0, dy: 0, wheel: 0 });
  if (led?.cam !== op.cam || led.hand !== op.hand) led = { cam: op.cam, hand: op.hand, at: { yaw: real.yaw, tilt: real.tilt, fov: real.fov }, op: { ...cameras.still(), cam: op.cam, hand: op.hand }, keys: '0 0 0', unsent: false, sentAt: 0, movedAt: now };
  const keys = `${turn} ${zoom} ${+home}`;
  if (keys !== led.keys) { led.keys = keys; sendAct('steer', [turn, zoom, +home]); }
  if (real.broken || real.dirty || (!op.hand && view.ops.some((o) => o.hand && o.cam === op.cam))) { // kaputt, oder jemand führt sie von Hand
    Object.assign(led, { at: { yaw: real.yaw, tilt: real.tilt, fov: real.fov }, unsent: false });
    Object.assign(led.op, cameras.still());
    return;
  }
  Object.assign(led.op, { turn, zoom, home });
  if (home) led.unsent = false;
  else if (dx || dy || wheel) { cameras.pointAt(led.at, led.op, dx, dy, wheel); led.unsent = true; }
  cameras.drive(led.at, led.op, dt * 1000);
  if (led.unsent && now - led.sentAt >= AIM_STEP) { const { yaw, tilt, fov } = led.op.goal; sendAct('aim', [yaw, tilt, fov]); Object.assign(led, { unsent: false, sentAt: now }); }
  if (led.unsent || turn || zoom || home || Object.values(led.op.pull).some(Boolean)) led.movedAt = now;
  else if (now - led.movedAt > SETTLED) {
    led.op.goal = null;
    for (const k of ['yaw', 'tilt', 'fov']) led.at[k] += (real[k] - led.at[k]) * (1 - Math.exp(-6 * dt));
  }
}
function steer(op, turn, zoom, home, now, dt) {
  if (op) predict(op, turn, zoom, home, now, dt); else { led = null; Object.assign(mouse, { dx: 0, dy: 0, wheel: 0 }); }
  me.cam = led && { i: led.cam, ...led.at };
  const shoulder = view.field.by === myId, hand = op?.hand ? op.cam : null, looks = hand ?? (shoulder ? cameras.FIELD : null);
  if (looks !== gripped) {
    gripped = looks;
    $('finder').hidden = looks === null;
    $('finder').classList.toggle('free', shoulder);
    world.setFinder(looks === null ? null : $('finder').getBoundingClientRect());
  }
  for (const o of view.ops) if (Object.values(o.id === myId && led ? led.op.pull : o.pull).some(Boolean)) every(`servo${o.cam}`, 240, now, () => play('servo', STUDIO(L.CAMS[o.cam]), 0.5));
  if (shoulder) {
    $('finder').classList.toggle('good', cameras.framed(view));
    $('finder').classList.toggle('live', view.live === cameras.FIELD);
    $('finderName').textContent = view.live === cameras.FIELD ? 'Kamera 4, auf Sendung' : 'Kamera 4';
  }
  if (!op) return;
  if (hand !== null) {
    const { yaw, tilt } = led.at;
    Object.assign(me, cameras.behind(hand, yaw), { yaw, pitch: tilt - cameras.homeOf(hand).tilt });
    $('finder').classList.toggle('good', cameras.shows(hand, { ...view.cams[hand], ...led.at }, cameras.onScreen(view)));
    $('finder').classList.toggle('live', view.live === hand);
    $('finderName').textContent = view.live === hand ? `Kamera ${hand + 1}, auf Sendung` : `Kamera ${hand + 1}`;
  }
  else { // am Joystick wandert der Blick auf den Monitor dieser Kamera, die Maus gehört der Kamera
    const to = world.feedAt(op.cam), dx = to.x - me.x, dz = to.z - me.z, yaw = Math.atan2(-dx, -dz), k = 1 - Math.exp(-7 * dt);
    me.yaw += Math.atan2(Math.sin(yaw - me.yaw), Math.cos(yaw - me.yaw)) * k;
    me.pitch += (Math.atan2(to.y - me.eye, Math.hypot(dx, dz)) - me.pitch) * k;
  }
}

// ---------- Hauptschleife ----------
let last = performance.now(), movedAt = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (view?.phase === 'running') {
    watchSpeed(dt);
    const ahead = now - receivedAt;
    const rest = Math.max(0, (view.pre ? view.pre.left : showTime(view.rundown) - view.t) - ahead), s = Math.ceil(rest / 1000);
    // Genau nur im Vorlauf samt Countdown und im Finale, sonst grob in Minuten
    const exact = view.pre || segmentAt(view.rundown, view.t).id === 'finale';
    $('clock').textContent = exact ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `ca. ${Math.max(1, Math.round(rest / 60_000))} min`;

    // Laufen: Geschwindigkeit federt weich auf den Zielwert
    const on = (...codes) => playing() && controls.down(...codes);
    const fx = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'), fz = on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp');
    // Sitzplatz: Der Host entscheidet, wer sitzt. Loslaufen oder Springen lässt aufstehen
    const chair = guestShow.onChair(view) === myId, desk = contest.deskOf(view, myId), sits = chair || view.seat === myId, op = cameras.opOf(view, myId), mark = onMark(view) === myId, table = standin.presenter(view) === myId, stays = sits || desk >= 0 || mark || table || !!op, place = placeOf(view, myId);
    if (place !== me.place) {
      const left = me.place;
      me.place = place;
      Object.assign(me, place === 'chair' ? { x: L.GUEST.x, z: L.GUEST.z + 0.17, yaw: Math.PI, pitch: 0, y: 0, vy: 0 } : place === 'desk' ? { ...L.DESKS[desk], yaw: Math.PI, pitch: -0.25, y: 0, vy: 0 } : place === 'table' ? { ...L.HOST, yaw: Math.PI, pitch: -0.05, y: 0, vy: 0 } : place === 'mark' ? { ...view.stage.spot, yaw: Math.PI, pitch: view.stage.kind === 'cooking' ? -0.35 : 0, y: 0, vy: 0 } : place ? { ...L.SEAT, yaw: 0, pitch: 0, y: 0, vy: 0 } : left === 'chair' ? L.GUEST_OUT : left === 'table' ? L.TABLE_OUT : left === 'desk' || left === 'mark' ? {} : L.SEAT_OUT);
      me.vx = me.vz = 0;
      me.shove.x = me.shove.z = 0;
    }
    if (place === 'crowd' && (fx || fz || on('Space'))) every('stand', 400, now, () => sendAct('stand'));
    runRig(dt, now, on);
    steer(op, fx, -fz, on('KeyR'), now, dt);
    fanRing(now);
    const boosted = (view.players.find((p) => p.id === myId)?.boost ?? 0) > view.t, mine = change.heldBy(view, myId);
    $('boost').hidden = !boosted;
    const boxes = (view.sets ?? []).filter((k) => k !== mine).map(L.setBox).concat([L.hostBox(view.host)], curtain.curtainBox(view)); // eine rollende Kulisse schiebt auch Stehende zur Seite
    const door = doors.openDoors(view);
    const { landed, footstep } = stepBody(me, { fx, fz, jump: on('Space'), crouch: on('KeyC') }, dt, {
      stays, sits, top: (mine ? change.SPEED[mine.holders.length] : (boosted ? 5.8 : 4.3)) * (view.mishaps.some((m) => m.type === 'fan' && leadsFan(m, myId)) ? FAN_LEAD : 1), crouchFactor: mine ? 1 : 0.5,
      collide: (m) => L.collide(m, 0.3, boxes, door), // in kleinen Schritten, damit ein Schubser niemanden durch die Wand drückt
    });
    if (landed) play('land', null, 0.5);
    if (footstep) play('step', null, 0.35);
    listen(me.x, me.z, me.yaw, L.roomOf(me.x, me.z));
    if (now - movedAt > STEP) { movedAt = now; sendMove({ x: me.x, z: me.z, yaw: me.yaw, pitch: me.pitch, y: me.y, low: me.low }); }

    const c = view.mishaps.find((m) => m.type === 'curse' && m.phase === 'on');
    me.curse = null;
    if (c) {
      const frozen = !!view.ad || view.mishaps.some((m) => m.type === 'boss' && m.phase === 'on');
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
  const town = view?.stage?.kind === 'weather' ? view.stage.place : null;
  me.caption = town === null || view.pre?.probe?.quiet > view.t ? '' : weather.caption(view.stage, !!lineOf('hostWeather', town) && getVolume() > 0);
  world.render(view, dt, me);
  if (view?.phase === 'running') {
    target = playing() ? findTarget() : null;
    me.target = target?.id;
    $('prompt').style.setProperty('--hold', use.tick(target, now));
    $('prompt').classList.toggle('shown', !!target);
    $('crosshair').classList.toggle('on', !!target);
    $('pushKey').hidden = $('pushLabel').hidden = !target?.mate;
    if (target) $('promptText').textContent = target.hold && !target.tap ? `${target.label} (halten)` : target.label;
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
