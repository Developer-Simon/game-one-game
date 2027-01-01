import { CHARACTER_SOUNDS, buffer, rnd } from './synth.js';
export { buffer, rnd };

// Everything a game brings along: its sounds and songs. Set once by configureAudio before the first use.
let cfg = { sounds: {}, ducking: {}, stings: {}, songs: [], loadAll: (id, jobs) => Promise.all(jobs) };
let places = []; // after an interruption a song goes on at the start of a bar

// base = URL next to which recordings/ and speech/ lie; loadAll runs the loading jobs of one kind (the game can show progress)
export function configureAudio(options) {
  cfg = { ...cfg, ...options };
  places = cfg.songs.map(() => 0);
}

export function playBuffer(c, o, t, b, gain = 1) {
  const s = c.createBufferSource(), g = c.createGain();
  s.buffer = b;
  g.gain.value = gain;
  s.connect(g).connect(o);
  s.start(t);
}

// ---------- Mixer ----------
let ctx, master, reverb, music, musicTone, duck, recordings = {};
const saved = (key, or) => Number(localStorage.getItem(key) ?? or);
let volume = saved('volume', 60), musicVolume = saved('music', 35);
const ear = { x: 0, z: 0, yaw: 0, room: 'studio' };

export const audio = () => ctx;
export const getVolume = () => volume;
export function setVolume(v) { volume = v; localStorage.setItem('volume', v); if (master) master.gain.value = v / 100; }
export const getMusic = () => musicVolume;
export function setMusicVolume(v) { musicVolume = v; localStorage.setItem('music', v); if (music) music.gain.value = v / 100; }

// Reverb of a medium-sized, damped studio
export function createReverb(c) {
  const r = c.createConvolver();
  r.buffer = buffer(c, 'room', 1.3, (d, rate) => {
    let low = 0;
    for (let i = 0; i < d.length; i++) {
      const s = i / rate;
      low += ((Math.random() * 2 - 1) - low) * (0.75 - Math.min(0.6, s)); // high tones fade out first
      d[i] = low * Math.exp(-s * 5) * Math.min(1, s * 120);
    }
  }, 2);
  return r;
}

// Browsers only allow sound after a click, so call this when joining
export function unlock() { loadSounds(); ctx.resume(); }

// Loading starts earlier, the sound stays paused until the click
export function loadSounds() {
  if (ctx) return;
  ctx = new AudioContext();
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.ratio.value = 6;
  master = ctx.createGain();
  master.gain.value = volume / 100;
  master.connect(limiter).connect(ctx.destination);
  reverb = createReverb(ctx);
  reverb.connect(master);
  music = ctx.createGain();
  music.gain.value = musicVolume / 100;
  musicTone = ctx.createBiquadFilter();
  musicTone.frequency.value = 16_000;
  duck = ctx.createGain();
  music.connect(musicTone).connect(duck).connect(master);
  cfg.prepare?.(ctx);
  loadRecordings();
  loadSpeech();
}

// Where the voices come from: first the core, then the game (if it has a base). The game's files win.
const voiceBases = () => [new URL('./voices/', import.meta.url), cfg.base].filter(Boolean);

// recordings/list.json: { "goat": [{ "file": "goat-1.wav", "rate": 1, "gain": 1 }] }. With several takes, one is picked at random.
// A name in the game's list replaces the core takes of that name.
export async function loadRecordings() {
  const source = {}; // name -> { base, takes }
  for (const base of voiceBases()) {
    const list = await fetch(new URL('recordings/list.json', base), { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
    for (const [name, takes] of Object.entries(list)) source[name] = { base, takes };
  }
  const next = {};
  await cfg.loadAll('recordings', Object.entries(source).flatMap(([name, { base, takes }]) => takes.map(async (take) => {
    try {
      const data = await fetch(new URL(`recordings/${take.file}`, base), { cache: 'no-cache' }).then((r) => r.arrayBuffer());
      (next[name] ??= []).push({ ...take, buffer: await ctx.decodeAudioData(data) });
    } catch { console.warn(`Aufnahme fehlt: ${take.file}`); }
  })));
  recordings = next;
  cfg.onRecordings?.(ctx, recordings);
}

// Plays a take and returns its length in seconds
let lastTake = {};
export function playTake(c, out, t, name, { buffer, rate = 1, gain = 1 }, vary = 0.03) {
  const s = c.createBufferSource(), g = c.createGain();
  s.buffer = buffer;
  s.playbackRate.value = rate * rnd(1 - vary, 1 + vary);
  g.gain.value = gain;
  s.connect(g).connect(out);
  s.start(t);
  return buffer.duration / s.playbackRate.value;
}
function takeOf(name) {
  const all = recordings[name];
  let i = Math.floor(Math.random() * all.length);
  if (all.length > 1 && i === lastTake[name]) i = (i + 1) % all.length; // never the same take twice in a row
  lastTake[name] = i;
  return all[i];
}

let duckUntil = 0, duckLevel = 1;
function makeRoom(name, t, length) {
  const [level, time = length] = cfg.ducking[name] ?? [];
  if (level === undefined || (t < duckUntil && level > duckLevel)) return;
  duckLevel = level;
  duckUntil = t + time;
  duck.gain.cancelScheduledValues(t);
  duck.gain.setTargetAtTime(level, t, 0.04);
  duck.gain.setTargetAtTime(1, duckUntil, 0.25);
}

export function listen(x, z, yaw, room) {
  Object.assign(ear, { x, z, yaw, room });
  // The studio music comes from the hall and sounds muffled next door
  musicTone?.frequency.setTargetAtTime(room === 'studio' ? 16_000 : 520, ctx.currentTime, 0.12);
}

// A place in the room: without a location it sits right at the ear; with { x, z, room } it is damped by distance, direction and walls
function channel(at, gain) {
  const out = ctx.createGain(), wet = ctx.createGain(), p = ctx.createStereoPanner(), f = ctx.createBiquadFilter();
  out.connect(f).connect(p);
  p.connect(master);
  p.connect(wet).connect(reverb);
  const aim = (at, gain, set = (param, v) => param.setTargetAtTime(v, ctx.currentTime, 0.08)) => {
    const dx = at ? at.x - ear.x : 0, dz = at ? at.z - ear.z : 0, d = Math.hypot(dx, dz), wall = at?.room && at.room !== ear.room;
    set(out.gain, gain * (wall ? 0.6 : 1) / (1 + d * 0.16));
    set(wet.gain, at ? Math.min(0.7, 0.16 + d * 0.045) : 0.12);
    set(p.pan, d < 0.3 ? 0 : 0.8 * (dx * Math.cos(ear.yaw) - dz * Math.sin(ear.yaw)) / d);
    set(f.frequency, wall ? 650 : at ? Math.max(5000, 17_000 - d * 900) : 20_000);
  };
  aim(at, gain, (param, v) => { param.value = v; });
  return { out, aim, close() { p.disconnect(); wet.disconnect(); } };
}

// Returns the duration in ms if a take plays, otherwise 0
export function play(name, at, gain = 1) {
  if (ctx?.state !== 'running' || volume <= 0) return 0;
  if (cfg.stings[name]) gain *= cfg.stings[name] * musicVolume / 100;
  const { out, close } = channel(at, gain), t = ctx.currentTime + 0.012;
  let time = 0;
  if (recordings[name]) time = playTake(ctx, out, t, name, takeOf(name)); else (cfg.sounds[name] ?? CHARACTER_SOUNDS[name])?.(ctx, out, t); // most emotes only exist spoken
  cfg.onPlay?.({ ctx, name, time, out, t, recordings });
  makeRoom(name, t, time || 0.5);
  setTimeout(close, Math.max(9500, time * 1000 + 500));
  return time * 1000;
}

// ---------- Soundboard: one line per player, a new one cuts off the old one ----------
const memeVoices = new Map();
let memeVolume = saved('memes', 80);
export const getMemeVolume = () => memeVolume;
export function setMemeVolume(v) { memeVolume = v; localStorage.setItem('memes', v); }
export function hushMemes() { for (const stop of [...memeVoices.values()]) stop(); }
export function playMeme(who, buffer, at) {
  memeVoices.get(who)?.();
  if (ctx?.state !== 'running' || volume <= 0 || memeVolume <= 0) return;
  const { out, close } = channel(at, memeVolume / 80), s = ctx.createBufferSource();
  const stop = () => { s.onended = null; s.stop(); memeVoices.delete(who); setTimeout(close, 2000); };
  s.buffer = buffer;
  s.connect(out);
  s.start();
  s.onended = stop;
  memeVoices.set(who, stop);
  makeRoom('meme', ctx.currentTime, buffer.duration);
}

// ---------- Spoken texts: speech/lines.json, generated in advance with audio-workshop/audio.sh ----------
let lines = {}, mouth = null;
async function loadSpeech() {
  const source = {}; // pool -> { get, texts }
  for (const base of voiceBases()) {
    const get = (file) => fetch(new URL(`speech/${file}`, base), { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(file); return r; });
    const all = await get('lines.json').then((r) => r.json()).catch(() => ({}));
    for (const [pool, texts] of Object.entries(all)) source[pool] = { get, texts };
  }
  await cfg.loadAll('speech', Object.entries(source).flatMap(([pool, { get, texts }]) => texts.map(async (line, i) => {
    try { (lines[pool] ??= [])[i] = { ...line, buffer: await ctx.decodeAudioData(await (await get(`${pool}-${i + 1}.mp3`)).arrayBuffer()) }; } catch { console.warn(`Text fehlt: ${pool}-${i + 1}`); }
  })));
}
// Line i from a group (counts in a circle), undefined if there is none
export const lineOf = (pool, i) => lines[pool]?.[i % lines[pool].length];
// Only one person speaks on stage at a time. skip = seconds to skip at the start. Returns the duration in ms
export function say(line, at, gain, skip = 0) {
  hush();
  if (ctx?.state !== 'running') return 0;
  const { out, aim, close } = channel(at, gain), s = ctx.createBufferSource(), lips = ctx.createGain(), t = ctx.currentTime + 0.012;
  s.buffer = line.buffer;
  s.connect(lips).connect(out);
  s.start(t, skip);
  s.onended = close;
  mouth = { s, lips, aim };
  makeRoom('speech', t, line.buffer.duration - skip);
  return (line.buffer.duration - skip) * 1000;
}
// A shout from the crew, may overlap
export function shout(line, at) {
  if (ctx?.state !== 'running') return;
  const { out, close } = channel(at, 0.9);
  playBuffer(ctx, out, ctx.currentTime + 0.012, line.buffer);
  setTimeout(close, 3500);
}
export const aimMouth = (at, gain) => mouth?.aim(at, gain);
export function hush() {
  if (!mouth) return;
  mouth.lips.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
  mouth.s.stop(ctx.currentTime + 0.2);
  mouth = null;
}
// The beep covers what is being said
export function bleep(seconds = 0.6) {
  mouth?.lips.gain.setTargetAtTime(0, ctx.currentTime, 0.005);
  mouth?.lips.gain.setTargetAtTime(1, ctx.currentTime + seconds, 0.01);
}

// ---------- Studio music: every part of the show has its own piece ----------
let playing = null, current = null, nextStep = 0, rush = 0;
const bandGain = () => (cfg.songs[playing].level ?? 1) * 0.9;

// index = song, null = silence. wait = seconds until it comes in, e.g. until the jingle is over
export function setMusic(index, wait = 0.15) {
  if (index === playing) return;
  playing = index;
  if (!ctx) return;
  const old = current;
  current = null;
  if (old) {
    old.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
    setTimeout(() => { old.gain.disconnect(); old.wet.disconnect(); }, 900);
  }
  if (index === null) return;
  const gain = ctx.createGain(), room = ctx.createGain(), wet = createReverb(ctx);
  gain.gain.value = bandGain();
  gain.connect(music);
  room.connect(wet).connect(gain);
  current = { gain, wet, band: cfg.createBand(ctx, gain, room) };
  current.band.rush(rush);
  places[index] = index === cfg.loopFrom ? 0 : Math.floor(places[index] / 16) * 16; // every film starts with the hook
  nextStep = ctx.currentTime + wait;
}
// All songs back to the start, at the beginning of a show
export const rewind = () => places.fill(0);
export const songPlace = () => (playing === null ? 0 : places[playing]);
// Beats of the running music, for juggling. Without music the clock keeps counting at the same tempo
export const beat = () => (playing !== null && ctx?.state === 'running' ? (places[playing] - (nextStep - ctx.currentTime) * cfg.songs[playing].bpm / 15) / 4 : performance.now() / 625);
// 0 = calm, 1 = frantic: drums and clavinet come in
export function setRush(x) { if (x === rush) return; rush = x; current?.band.rush(x); }

setInterval(() => {
  if (!current || ctx.state !== 'running') return;
  if (nextStep < ctx.currentTime) nextStep = ctx.currentTime + 0.05; // after a pause, do not catch up on everything
  const ahead = document.hidden ? 1.6 : 0.3; // in the background the browser only wakes us once per second
  while (nextStep < ctx.currentTime + ahead) {
    if (musicVolume > 0) current.band.step(cfg.songs[playing], places[playing], nextStep);
    places[playing]++;
    nextStep += 15 / cfg.songs[playing].bpm;
  }
}, 80);