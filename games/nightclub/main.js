// Wires the club together: lobby, network, input, movement and the frame loop
import * as THREE from 'three';
import { createWorld } from './world.js';
import { createClub } from './rules.js';
import * as L from './layout.js';
import { createRoom, joinRoom } from '../../core/net.js';
import { hostSession, joinSession, startClock } from '../../core/session.js';
import { createLooks } from '../../core/looks.js';
import { loadCharacter } from '../../core/character.js';
import { createControls } from '../../core/controls.js';
import { stepBody } from '../../core/movement.js';
import { pickMate } from '../../core/interact.js';
import { createToast, floatIcon } from '../../core/hud.js';
import { backup, memes } from '../../core/soundboard/memes.js';
import { createSoundboard } from '../../core/soundboard/ui.js';
import { createReactions } from '../../core/soundboard/reactions.js';
import { EMOTES, VOICES } from '../../core/gestures/emotes.js';
import { editorLink, emoteButtons } from '../../core/lobby.js';
import { getMemeVolume, getVolume, hushMemes, listen, loadSounds, playMeme, setMemeVolume, setVolume, unlock } from '../../core/audio.js';

const PREFIX = 'nightclub-', STEP = 1000 / 12;
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
const debug = new URLSearchParams(location.search).has('debug');
const toast = createToast($('toast'));
const said = (icon) => floatIcon($('said'), icon);

const looks = createLooks();
const world = createWorld($('view'), { looks });
const room = location.hash.slice(1);
let guest = null, view = null, myId = null, socialSeen = 0;
let inside = false; // false: still in the lobby, the group picture; true: in the club
let sendAct = () => {}, sendMove = () => {};
const me = { x: 0, z: 4, yaw: 0, pitch: 0, speed: 0, stride: 0, y: 0, vy: 0, low: false, eye: 1.62, vx: 0, vz: 0, shove: { x: 0, z: 0 } };

let emotedAt = 0;
function emote(i) {
  const now = performance.now();
  if (!EMOTES[i] || now - emotedAt < 600) return;
  emotedAt = now;
  $('emotes').classList.remove('open');
  sendAct('emote', i);
}

const soundboard = createSoundboard({
  send: (id) => (id.startsWith('emote:') ? emote(Number(id.slice(6))) : sendAct('board', id)),
  preview: async (id) => { unlock(); const buffer = memes.get(id) ?? await backup(id, view?.players.find((p) => p.id === myId)?.voice ?? 0); if (buffer) playMeme('preview', buffer, null); },
  volume: getMemeVolume, setVolume: setMemeVolume,
});

let target = null;
const controls = createControls({
  canvas: $('view'), me, debug, soundboard,
  running: () => inside, playing: () => playing(), sensitivity: () => sensitivity,
  onUse: (isDown) => { if (isDown && playing() && target) sendAct(target.act, target.mate); },
  onKey: (code, e) => {
    if (e.repeat) return false;
    if (code === 'KeyF' && target) sendAct('push', target.mate);
    if (/^(Digit|Numpad)[1-6]$/.test(code)) emote(code.at(-1) - 1);
    return false;
  },
  onBoardTap: () => $('emotes').classList.toggle('open'),
  onLockChange: () => showSheets(),
});
const playing = () => inside && (controls.locked() || debug);

const socialEvent = createReactions({
  view: () => view, myId: () => myId, say: said, toast,
  gesture: (id, kind, more) => world.gesture(id, kind, more),
  place: (p) => ({ x: p.x, z: p.z, room: 'club' }),
  lobby: () => !inside,
  shove: (x, z) => { me.shove.x += x; me.shove.z += z; },
});

function showSheets() {
  const which = !view ? 'home' : !inside ? 'lobby' : controls.locked() || debug ? null : 'pause';
  for (const s of $('sheets').querySelectorAll('.sheet')) s.hidden = s.id !== which;
  $('hud').hidden = which !== null;
}

function renderCrew() {
  $('crew').replaceChildren(...view.players.map((p) => {
    const dot = el('i');
    dot.style.background = p.color;
    return el('li', {}, dot, el('span', {}, p.name + (p.id === myId ? ' (du)' : '')));
  }));
  const mine = view.players.find((p) => p.id === myId);
  [...$('voices').children].forEach((b, i) => b.setAttribute('aria-pressed', i === mine?.voice));
}

function receive(v, id) {
  const first = !view;
  if (first) socialSeen = v.social.at(-1)?.id ?? 0;
  view = v;
  myId = id;
  renderCrew();
  if (first) {
    const mine = v.players.find((p) => p.id === id);
    Object.assign(me, { x: mine.x, z: mine.z, yaw: Math.atan2(mine.x, mine.z), pitch: 0 });
    showSheets();
  }
  for (const e of v.social) if (e.id > socialSeen) { socialSeen = e.id; socialEvent(e); }
}

// ---------- Joining ----------
const setMessage = (text) => { $('message').textContent = text; };
const fail = (text) => { guest = view = null; inside = false; setMessage(text); $('go').disabled = false; document.exitPointerLock?.(); showSheets(); };
const ERRORS = { 'peer-unavailable': 'Diesen Raum gibt es nicht (mehr).', 'no-connection': 'Keine Direktverbindung zum Host möglich. Lasst mal jemand anderen hosten.' };
const onError = (type) => {
  const text = ERRORS[type] ?? `Verbindungsproblem (${type}). Versuch es noch mal.`;
  if (view) toast(text, 'bad'); // already inside: stay there
  else fail(text);
};

function hostGame(name, look) {
  const game = createClub();
  game.join('host', name);
  const session = hostSession({
    game,
    looks,
    look,
    open: (h) => createRoom(PREFIX, h),
    onView: receive,
    onReady: (code) => { $('link').value = `${location.href.split('#')[0]}#${code}`; setMessage(''); game.start(); session.publish(); },
    onError,
  });
  sendAct = session.act;
  sendMove = session.move;
  startClock(STEP / 2, (dt) => session.step(dt));
  if (debug) window.game = game;
}

function joinGame(name, look) {
  const session = joinSession({
    looks,
    open: (h) => joinRoom(PREFIX, room, h),
    onReady: (s) => { guest = s; s.join(name, look); },
    onView: (v, id) => { setMessage(''); receive(v, id); },
    onFull: () => fail('Der Club ist voll.'),
    onLeave: () => { hushMemes(); soundboard.cancel(); fail('Der Host hat den Club verlassen.'); },
    onError,
  });
  sendAct = session.act;
  sendMove = session.move;
}

$('name').value = localStorage.getItem('name') ?? '';
editorLink($('toEditor'), $('name'));
$('go').textContent = room ? 'Dazukommen' : 'Club aufmachen';
$('startForm').onsubmit = (ev) => {
  ev.preventDefault();
  const name = $('name').value.trim();
  if (!name) return;
  localStorage.setItem('name', name);
  $('go').disabled = true;
  unlock();
  setMessage('Verbinde …');
  const look = loadCharacter();
  if (guest) guest.join(name, look);
  else if (room) joinGame(name, look);
  else hostGame(name, look);
};
$('resume').onclick = () => controls.lock();
$('copy').onclick = async () => {
  $('link').select();
  try { await navigator.clipboard.writeText($('link').value); $('copy').textContent = 'Kopiert'; } catch { /* the link stays selected */ }
};
$('emoteList').append(...EMOTES.map((e, i) => el('li', {}, el('kbd', {}, i + 1), `${e.icon} ${e.name}`)));
$('voices').append(...VOICES.map((name, i) => el('button', { type: 'button', onclick: () => sendAct('voice', i) }, name)));
emoteButtons($('lobbyEmotes'), emote);
$('enter').onclick = () => { inside = true; showSheets(); controls.lock(); };
$('toLobby').onclick = () => { inside = false; showSheets(); };

let sensitivity = Number(localStorage.getItem('sensitivity') ?? 100);
$('sensitivity').value = sensitivity;
$('sensitivity').oninput = () => { sensitivity = Number($('sensitivity').value); localStorage.setItem('sensitivity', sensitivity); };
$('volume').value = getVolume();
$('volume').oninput = () => setVolume(Number($('volume').value));

// ---------- Frame loop ----------
const forward = new THREE.Vector3();
let last = performance.now(), movedAt = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  target = null;
  if (inside && view) {
    const on = (...codes) => playing() && controls.down(...codes);
    stepBody(me, {
      fx: on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'), fz: on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp'),
      jump: on('Space'), crouch: on('KeyC'),
    }, dt, { collide: (m) => L.collide(m) });
    listen(me.x, me.z, me.yaw, 'club');
    if (now - movedAt > STEP) { movedAt = now; sendMove({ x: me.x, z: me.z, yaw: me.yaw, pitch: me.pitch, y: me.y, low: me.low }); }
    if (playing()) {
      forward.set(-Math.sin(me.yaw) * Math.cos(me.pitch), Math.sin(me.pitch), -Math.cos(me.yaw) * Math.cos(me.pitch));
      target = pickMate(view.players, { me: { id: myId, x: me.x, z: me.z }, eye: world.camera.position, forward, here: '', roomOf: () => '', time: view.t });
    }
  }
  $('prompt').classList.toggle('shown', !!target);
  $('crosshair').classList.toggle('on', !!target);
  if (target) $('promptText').textContent = target.label;
  world.render(view, dt, me, myId, target?.id, inside);
}
loadSounds();
world.resize();
showSheets();
requestAnimationFrame(frame);
if (debug) Object.assign(window, { me, world, current: () => ({ view, target }), enter: () => $('enter').click() });
