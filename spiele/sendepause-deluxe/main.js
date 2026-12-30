import * as THREE from 'three';
import { createGame } from './rules.js';
import { CURSES, LEVELS, MISHAPS, SEGMENTS, SHOW, tuning } from './mishaps.js';
import * as L from './layout.js';
import { EMOTES, VOICES } from './emotes.js';
import { createRoom, joinRoom } from './net.js';
import { createWorld } from './world.js';
import { aimMouth, bleep, getMusic, getVolume, hush, lineOf, listen, LOBBY, play, rewind, say, setMusic, setMusicVolume, setRush, setVolume, shout, unlock } from './sounds.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
const POSTS = {
  control: ['Regie', 'Im Regieraum (links hinten): Schalte immer auf die Kamera, in die der Moderator schaut.'],
  booth: ['Ton', 'In der Tonkabine (links vorn): Halte den Pegel im grünen Bereich und piepe Flüche weg.'],
  crowd: ['Publikum', 'Im Studio: Zieh am roten Hebel, bevor das Publikum einschläft.'],
};
const STEP = 1000 / 12; // so oft gehen Positionen und Spielstand übers Netz
const debug = new URLSearchParams(location.search).has('debug');

const world = createWorld($('view'));
const room = location.hash.slice(1);
let isHost = false, guest = null, view = null, receivedAt = 0, myId = null;
let chooseLevel = () => {}, sendAct = () => {}, sendMove = () => {};
const me = { x: 5, z: 2, yaw: 0, pitch: 0, speed: 0, stride: 0, lobby: true, id: null, curse: null };
const keys = new Set();
let locked = false;

// ---------- Beitreten ----------
const setMessage = (text) => { $('message').textContent = text; };
$('name').value = localStorage.getItem('name') ?? '';
$('go').textContent = room ? 'Der Crew beitreten' : 'Raum erstellen';
$('startForm').onsubmit = (ev) => {
  ev.preventDefault();
  const name = $('name').value.trim();
  if (!name) return;
  localStorage.setItem('name', name);
  $('go').disabled = true;
  unlock();
  setMessage('Verbinde …');
  if (guest) guest.send({ t: 'join', name });
  else if (room) joinGame(name);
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
  const game = createGame();
  game.join('host', name);
  const broadcast = () => {
    const v = game.view();
    for (const p of game.s.players) if (p.id === 'host') receive(v, 'host'); else net.send(p.id, { t: 'view', v, id: p.id });
  };
  const net = createRoom({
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

function joinGame(name) {
  const net = joinRoom(room, {
    onReady: () => { guest = net; net.send({ t: 'join', name }); },
    onMessage: (m) => {
      if (m.t === 'view') { setMessage(''); receive(m.v, m.id); }
      if (m.t === 'full') { setMessage('Die Sendung läuft schon oder die Crew ist voll. Versuch es nach der Runde noch mal.'); $('go').disabled = false; }
    },
    onLeave: () => { guest = view = null; me.lobby = true; hush(); setMusic(null); document.exitPointerLock?.(); $('go').disabled = false; setMessage('Der Host ist weg. Die Sendung ist vorbei.'); showSheets(); },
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
  const before = view?.phase;
  if (!view) socialSeen = v.social.at(-1)?.id ?? 0;
  view = v;
  myId = me.id = id;
  receivedAt = performance.now();
  const mine = v.players.find((p) => p.id === id), wish = localStorage.getItem('voice');
  if (!before && mine && wish !== null && Number(wish) !== mine.voice) setTimeout(() => sendAct('voice', Number(wish))); // die Stimme vom letzten Mal
  if (v.phase === 'running' && before !== 'running') {
    const spawn = L.SPAWNS[v.players.indexOf(mine) % L.SPAWNS.length];
    Object.assign(me, { x: spawn[0], z: spawn[1], yaw: Math.atan2(spawn[0] - L.HOST.x, spawn[1] - L.HOST.z), pitch: 0, lobby: false });
    laughs = 0; newsSeen = 0; segmentSeen = null;
    play('jingle');
    rewind();
    spoken = {}; remarked.clear(); gossip.clear(); turn = {}; punch = null;
    pauseTalk(2200);
    setMusic(0, 2.03); // genau nach dem Jingle
    sendMove({ x: me.x, z: me.z, yaw: me.yaw });
  }
  if (v.phase === 'over' && before === 'running') {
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
  for (const s of $('sheets').children) s.hidden = s.id !== which;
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
  const n = view.newspaper;
  if (n) {
    $('headline').textContent = n.title;
    $('finalRating').textContent = `Einschaltquote zum Schluss: ${n.rating} %`;
    $('moments').replaceChildren(...n.moments.map((m) => el('p', {}, m)));
    $('praise').textContent = n.praise ?? '';
    $('again').hidden = !isHost;
    $('wait').hidden = isHost;
  }
}

$('rundown').append(...SEGMENTS.map((g, i) => {
  const li = el('li', { title: g.name }, el('div', {}, el('i')));
  li.style.flex = g.until - (SEGMENTS[i - 1]?.until ?? 0);
  return li;
}));

let socialSeen = 0, laughs = 0, newsSeen = 0, segmentSeen = null, toastTimer;
const hintCards = new Map();

function toast(text, kind = '') {
  $('toast').textContent = text;
  $('toast').className = `glass shown ${kind}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('shown'), 4500);
}

const RESULT_SOUNDS = { 'goat-bad': 'burp', 'parcel-bad': 'ring', 'sneeze-good': 'sneeze', 'sneeze-bad': 'sneeze', 'applause-good': 'ovation', 'blackout-good': 'powerup' };
function renderHud() {
  const v = view;
  $('rating').textContent = `${Math.round(v.rating)} %`;
  $('ratingBar').style.transform = `scaleX(${v.rating / 100})`;
  $('ratingBar').style.background = v.rating < 25 ? '#ff5a72' : v.rating < 45 ? '#ffc23d' : '#6fe39a';
  for (const li of $('trouble').children) li.classList.toggle('bad', v.trouble[li.dataset.key]);
  const now = SEGMENTS.findIndex((g) => v.t < g.until);
  $('segment').textContent = SEGMENTS[now]?.name ?? '';
  [...$('rundown').children].forEach((li, i) => {
    const from = SEGMENTS[i - 1]?.until ?? 0;
    li.classList.toggle('now', i === now);
    li.querySelector('i').style.transform = `scaleX(${Math.max(0, Math.min(1, (v.t - from) / (SEGMENTS[i].until - from)))})`;
  });
  if (segmentSeen !== now && now >= 0) {
    if (segmentSeen !== null) { play('jingle'); setMusic(v.mishaps.some((m) => m.type === 'boss') ? null : now, 2.03); pauseTalk(2200); turn.since = performance.now(); toast(`Jetzt: ${SEGMENTS[now].name}`); }
    segmentSeen = now;
  }
  for (const e of v.news.filter((x) => x.id > newsSeen).reverse()) {
    newsSeen = e.id;
    toast(e.text, e.good ? 'good' : 'bad');
    const special = RESULT_SOUNDS[`${e.type}-${e.good ? 'good' : 'bad'}`];
    if (special) play(special);
    if (special === 'sneeze') pauseTalk(1200);
    if (special === 'ovation') setTimeout(() => play('ovation', null, 0.85), 4000); // zweite Welle
    if (e.item) { punch = { pool: e.type === 'prop' && !e.good ? 'noProp' : e.item, good: e.good }; pauseTalk(400); }
    if (e.type === 'curse' && e.good && performance.now() - beepedAt > 1500) { play('beep', { x: L.HOST.x, z: L.HOST.z, room: 'studio' }); bleep(); } // ein Kollege hat gepiept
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
  // Interview: Eine Kamera muss den Gast zeigen, und die Regie muss sie im richtigen Moment nehmen
  const onGuest = v.cams.findIndex((c) => c.aim === 'guest' && !c.broken && !c.dirty) + 1, interview = SEGMENTS[now]?.guest;
  if (interview && !onGuest && here !== 'booth') cards.push({ key: 'aim', text: here === 'studio' ? 'Keine Kamera zeigt den Studiogast. Schwenk eine zu ihm!' : 'Keine Kamera zeigt den Studiogast. Sag dem Studio, sie sollen eine schwenken!' });
  else if (v.speaker === 'guest' && here === 'control') cards.push({ key: 'guest', text: `Der Studiogast redet. Schalte auf Kamera ${onGuest}!` });
  if (!interview && here === 'studio' && v.cams.some((c) => c.aim === 'guest')) cards.push({ key: 'back', text: `Kamera ${v.cams.findIndex((c) => c.aim === 'guest') + 1} zeigt noch zum Gästesessel. Schwenk sie zurück zum Moderator!` });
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
function socialEvent({ type, from, to, dx, dz }) {
  const p = view.players.find((q) => q.id === from), mine = to === myId;
  if (!p) return;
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
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === $('view'); keys.clear(); release(); showSheets(); });
let sensitivity = Number(localStorage.getItem('sensitivity') ?? 100);
addEventListener('mousemove', (e) => {
  if (!locked) return;
  me.yaw -= e.movementX * 0.0022 * sensitivity / 100;
  me.pitch = Math.max(-1.45, Math.min(1.45, me.pitch - e.movementY * 0.0022 * sensitivity / 100));
});
const playing = () => view?.phase === 'running' && (locked || debug);
addEventListener('keydown', (e) => {
  if (!playing()) return;
  if (/^(Key[WASDE]|Arrow|Space)/.test(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'KeyE') press();
  if (e.code === 'KeyF' && target?.mate) sendAct('push', target.mate);
  if (e.code === 'KeyQ') $('emotes').classList.toggle('open');
  if (/^(Digit|Numpad)[1-6]$/.test(e.code)) emote(e.code.at(-1) - 1);
});
addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'KeyE') release(); });
addEventListener('mousedown', (e) => { if (locked && e.button === 0) press(); });
addEventListener('mouseup', release);
addEventListener('blur', () => { keys.clear(); release(); });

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
  const here = L.roomOf(me.x, me.z);
  let best = null, bestAngle = Infinity;
  for (const t of world.targets(view, me)) {
    toTarget.copy(t.pos).sub(world.camera.position);
    const flat = Math.hypot(toTarget.x, toTarget.z), angle = toTarget.angleTo(forward);
    if (flat > t.range || L.roomOf(t.pos.x, t.pos.z) !== here) continue;
    if (angle < (t.tight ? 0.2 : t.wide ? 0.6 : 0.42) && angle < bestAngle) { best = t; bestAngle = angle; }
  }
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

const PRESS_SOUNDS = { cut: 'click', quieter: 'click', louder: 'click', lever: 'lever', beep: 'beep', cable: 'snip', clap: 'clap', goat: 'goat', extinguisher: 'pickup', fire: 'spray', cam: 'rattle', fuse: 'lever', prop: 'pickup', host: 'pickup', fan: 'squeal', coffee: 'coffee', laugh: 'click', aim: 'swivel' };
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
  sendAct(target.id, target.id === 'beep' ? me.curse?.progress ?? 0 : undefined); // Timing lokal gemessen, damit Lag nicht stört
}
function release() { holding = null; me.holding = false; $('prompt').classList.remove('down'); }

// ---------- Umgebungsgeräusche ----------
const nextSound = {}, gossip = new Set();
const every = (name, ms, now, fn) => { if (now >= (nextSound[name] ?? 0)) { nextSound[name] = now + Math.max(ms, fn() || 0); } }; // Aufnahmen dürfen ausreden
const STUDIO = (p) => ({ ...p, room: 'studio' });
const AUDIENCE = { x: 5, z: 5.5, room: 'studio' };
function ambience(now) {
  const find = (type) => view.mishaps.find((m) => m.type === type);
  const goat = find('goat'), fire = find('fire'), parcel = find('parcel'), boss = find('boss');
  const once = (name, m, fn) => { if (nextSound[name] !== m.id) { nextSound[name] = m.id; fn(); } };
  const looks = boss?.phase === 'on', blackout = find('blackout'), fan = find('fan');
  setMusic(boss || blackout?.phase === 'on' ? null : SEGMENTS.findIndex((g) => view.t < g.until));
  setRush(blackout || boss ? 0 : [0, 0.35, 0.8, 1][Math.min(3, view.mishaps.length)]);
  if (goat) every('goat', goat.phase === 'warn' ? 1700 : 3400, now, () => play('goat', STUDIO(goat), 1.3));
  if (goat?.eaten > 0 && !goat.holder) every('munch', 900, now, () => play('munch', STUDIO(goat)));
  if (fire) every('fire', 400, now, () => play('crackle', STUDIO(L.STOVE), fire.phase === 'warn' ? 0.5 : 1.4));
  if (parcel) every('parcel', parcel.left < 8000 ? 250 : 500, now, () => play('tick', STUDIO(L.PARCEL_SPOTS[parcel.spot]), 1.5));
  if (find('sneeze')) every('sneeze', 1100, now, () => play('inhale', STUDIO(L.HOST), 1.8));
  if (boss?.phase === 'warn') every('boss', 620, now, () => play('bossStep', { ...L.EXIT, room: 'flur' }, 3.5));
  if (looks) { once('door', boss, () => play('door', STUDIO(L.EXIT), 1.3)); every('heart', 850, now, () => play('heartbeat')); }
  if (blackout?.phase === 'warn') once('flicker', blackout, () => play('flicker'));
  if (blackout?.phase === 'on') once('dark', blackout, () => play('powerdown'));
  if (fan) every('fan', fan.phase === 'warn' ? 1300 : 2100, now, () => play('squeal', fan.phase === 'warn' ? { ...L.EXIT, room: 'flur' } : STUDIO(fan), 1.3) + 500);
  if (view.mood < 0.25 || find('applause')) every('snore', 2300, now, () => play('snore', AUDIENCE, 1.2));
  else if (view.mood < 0.5 && !looks) every('yawn', 3500, now, () => play('yawn', AUDIENCE, 1.2)); // gleich schlafen sie ein
  // Getuschelt wird, wenn etwas passiert, das der Saal mitbekommt
  for (const m of view.mishaps) if (m.phase === 'on' && !['boss', 'camera', 'applause'].includes(m.type) && !gossip.has(m.id)) { gossip.add(m.id); if (!looks) play('murmur', AUDIENCE, 1.4); }
  if (view.mood > 0.97) every('cheer', 3500, now, () => play('cheer', AUDIENCE, 1.3));
  talk(now, find, looks);
}

// ---------- Was auf der Bühne gesagt wird ----------
// Alle Mitspieler zählen gleich mit und hören deshalb dieselben Sätze
const TOPICS = ['hostIntro', 'hostCook', 'hostBridge', 'hostFinale'], REMARKS = { goat: 'hostGoat', fire: 'hostFire', blackout: 'hostBlackout', fan: 'hostFan', prop: 'hostProp' };
let spoken = {}, remarked = new Set(), turn = {}, beepedAt = 0, punch = null; // punch = Pointe, die gleich fällt oder gerade läuft
const next = (pool, start = view.round * 3) => lineOf(pool, start + (spoken[pool] ?? 0));
const pauseTalk = (ms) => { hush(); nextSound.talk = performance.now() + ms; };
function talk(now, find, silent) {
  const curse = find('curse'), guest = view.speaker === 'guest' && !curse && !punch, at = STUDIO(guest ? L.GUEST : L.HOST), loud = 0.85 + view.level * 0.65;
  if (silent || find('sneeze')) return hush();
  aimMouth(at, loud);
  if (curse) return swear(now, curse, at, loud);
  if (turn.who !== view.speaker) { turn = { who: view.speaker, since: now, n: (turn.n ?? -1) + (view.speaker === 'host') }; if (!punch) pauseTalk(250); }
  if (now < (nextSound.talk ?? 0)) return;
  if (punch?.told) return void (punch = null);
  // Interview: je Sprecherwechsel ein Redebeitrag, Frage und Antwort haben dieselbe Nummer. Je Sendung ein anderes Gespräch
  const part = SEGMENTS.find((g) => view.t < g.until), size = guest ? 3 : 4;
  if (part?.guest && !punch && !turn.said) {
    turn.said = true;
    const line = turn.n < size && lineOf(guest ? 'guest' : 'hostTalk', view.round * size + turn.n);
    if (line && now - turn.since < 5000 && view.t + line.buffer.duration * 1000 < part.until) { nextSound.talk = now + say(line, at, loud) + 300; return; }
  }
  const remark = !guest && !punch && view.mishaps.find((m) => REMARKS[m.type] && m.phase === 'on' && !remarked.has(m.id));
  const pool = punch ? punch.pool : guest ? 'guest' : remark ? REMARKS[remark.type] : spoken.hostHello ? TOPICS[SEGMENTS.findIndex((g) => view.t < g.until)] : 'hostHello';
  const line = next(pool, pool === 'hostHello' ? view.round : undefined);
  if (part?.guest && !punch && line && (turn.n < 3 || view.t + line.buffer.duration * 1000 > part.until)) return; // erst nach dem Gespräch ist Platz für anderes
  if (remark) remarked.add(remark.id);
  spoken[pool] = (spoken[pool] ?? 0) + 1;
  if (punch) {
    const p = punch, time = line ? say(line, at, loud) : 0;
    p.told = true;
    nextSound.talk = now + time + 1800; // Zeit zum Lachen, oder für die peinliche Stille
    if (p.good) setTimeout(() => { if (punch === p && view.phase === 'running') play('laugh', AUDIENCE, 1.6); }, time + 100);
    return;
  }
  if (!line) { nextSound.talk = now + 2300 + Math.random() * 1100; return void play(guest ? 'guest' : 'phrase', at, loud); }
  nextSound.talk = now + say(line, at, loud) + 900;
}
// Der Fluch: Das schlimme Wort fällt genau dann, wenn der Balken in der Tonkabine rot ist
function swear(now, m, at, loud) {
  if (turn.curse !== m.id) { turn.curse = m.id; turn.sworn = turn.grumbled = false; pauseTalk(0); play('rude', at, loud); }
  if (m.phase !== 'on' || !me.curse || turn.sworn) return;
  const i = CURSES.findIndex(([start]) => start === m.sentence[0]), line = lineOf('hostCurse', i);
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
    const s = Math.ceil(Math.max(0, SHOW - view.t - ahead) / 1000);
    $('clock').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

    // Laufen: Geschwindigkeit federt weich auf den Zielwert
    const on = (...codes) => playing() && codes.some((c) => keys.has(c));
    let fx = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'), fz = on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp');
    const length = Math.hypot(fx, fz) || 1, sin = Math.sin(me.yaw), cos = Math.cos(me.yaw), soft = 1 - Math.exp(-14 * dt);
    const boosted = (view.players.find((p) => p.id === myId)?.boost ?? 0) > view.t, top = boosted ? 5.8 : 4.3;
    $('boost').hidden = !boosted;
    fx /= length; fz /= length;
    local.vx = (local.vx ?? 0) + ((fx * cos + fz * sin) * top - (local.vx ?? 0)) * soft;
    local.vz = (local.vz ?? 0) + ((fz * cos - fx * sin) * top - (local.vz ?? 0)) * soft;
    if (Math.hypot(local.vx, local.vz) < 0.05) local.vx = local.vz = 0;
    const px = me.x, pz = me.z;
    // In kleinen Schritten, damit ein Schubser niemanden durch die Wand drückt
    const mx = (local.vx + shove.x) * dt, mz = (local.vz + shove.z) * dt, steps = Math.ceil(Math.hypot(mx, mz) / 0.1);
    for (let i = 0; i < steps; i++) { me.x += mx / steps; me.z += mz / steps; L.collide(me); }
    shove.x *= Math.exp(-8 * dt);
    shove.z *= Math.exp(-8 * dt);
    if (Math.hypot(shove.x, shove.z) < 0.1) shove.x = shove.z = 0;
    me.speed = dt ? Math.hypot(me.x - px, me.z - pz) / dt : 0;
    me.stride += me.speed * dt * 0.62;
    if (Math.floor(me.stride) !== stepped) { stepped = Math.floor(me.stride); play('step', null, 0.35); }
    listen(me.x, me.z, me.yaw, L.roomOf(me.x, me.z));
    if (now - movedAt > STEP) { movedAt = now; sendMove({ x: me.x, z: me.z, yaw: me.yaw }); }

    const c = view.mishaps.find((m) => m.type === 'curse' && m.phase === 'on');
    me.curse = null;
    if (c) {
      const frozen = view.mishaps.some((m) => m.type === 'boss' && m.phase === 'on');
      const progress = Math.max(0, Math.min(1, 1 - (c.left - (frozen ? 0 : ahead)) / c.total));
      const [a, b, d] = c.sentence.map((t) => t.length), { start, width } = c;
      const said = progress < start ? a * progress / start : progress < start + width ? a + b * (progress - start) / width : a + b + d * (progress - start - width) / (1 - start - width);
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
if (debug) Object.assign(window, { me, world, current: () => ({ view, target: target?.id }), THREE });
