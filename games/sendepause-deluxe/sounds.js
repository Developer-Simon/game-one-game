// Alle Geräusche entstehen im Browser, die Musik spielt die Band in music.js.
// Eigene Aufnahmen ersetzen den erzeugten Klang. Sie liegen in recordings/, aufnehmen kann man sie im Klanglabor (npm run soundlab).
import { loadAll } from './loading.js';
import { CLIP, createBand, LOBBY, prepare, SONGS, STINGS } from './music.js';
export { LOBBY };

const hz = (n) => 440 * 2 ** ((n - 69) / 12);
const rnd = (a, b) => a + Math.random() * (b - a);

// ---------- Bausteine: c = AudioContext, out = Ausgang, t = Startzeit ----------
function envelope(c, out, t, { gain, attack = 0.004, time, hold = 0 }) {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + attack);
  g.gain.setValueAtTime(gain, t + attack + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(time, attack + hold + 0.01));
  g.connect(out);
  return g;
}

function tone(c, out, t, { from, to = from, time = 0.2, bend = time, type = 'sine', gain = 0.3, attack, hold, lowpass, lowpassTo, detune = 0 }) {
  const o = c.createOscillator();
  let end = envelope(c, out, t, { gain, attack, time, hold });
  o.type = type;
  o.detune.value = detune;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + bend);
  if (lowpass) {
    const f = c.createBiquadFilter();
    f.frequency.setValueAtTime(lowpass, t);
    f.frequency.exponentialRampToValueAtTime(lowpassTo ?? lowpass, t + time);
    f.connect(end);
    end = f;
  }
  o.connect(end);
  o.start(t);
  o.stop(t + time + 0.02);
}

const buffers = new WeakMap(); // je AudioContext einmal gerechnete Klänge
function buffer(c, name, seconds, fill, channels = 1) {
  if (!buffers.has(c)) buffers.set(c, {});
  const all = buffers.get(c);
  if (!all[name]) {
    all[name] = c.createBuffer(channels, Math.ceil(seconds * c.sampleRate), c.sampleRate);
    for (let i = 0; i < channels; i++) fill(all[name].getChannelData(i), c.sampleRate);
  }
  return all[name];
}
const white = (c) => buffer(c, 'white', 2, (d) => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });

function noise(c, out, t, { time = 0.1, freq = 1500, to = freq, q = 1, gain = 0.4, attack = 0.002, hold, type = 'bandpass' }) {
  const s = c.createBufferSource(), f = c.createBiquadFilter();
  s.buffer = white(c);
  s.loop = true;
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(freq, t);
  f.frequency.exponentialRampToValueAtTime(to, t + time);
  s.connect(f).connect(envelope(c, out, t, { gain, attack, time, hold }));
  s.start(t, Math.random() * 1.5);
  s.stop(t + time + 0.02);
}

// Stimme: Stimmband-Ton durch drei Mundraum-Resonanzen. Damit sprechen Moderator, Ziege und Publikum.
const VOWELS = { a: [760, 1250, 2500], e: [480, 1900, 2550], i: [300, 2200, 2950], o: [480, 860, 2400], u: [320, 740, 2250], ae: [720, 1750, 2600] };
function voice(c, out, t, { pitch, to = pitch, time, vowel = 'a', vowelTo = vowel, gain = 0.5, attack = 0.02, hold = time * 0.5, shake = 0, shakeDepth = 0.5, breath = 0.06, size = 1 }) {
  const env = envelope(c, out, t, { gain, attack, time, hold }), mix = c.createGain(), o = c.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(pitch, t);
  o.frequency.exponentialRampToValueAtTime(to, t + time);
  VOWELS[vowel].forEach((f, i) => {
    const b = c.createBiquadFilter(), g = c.createGain();
    b.type = 'bandpass';
    b.frequency.setValueAtTime(f * size, t);
    b.frequency.linearRampToValueAtTime(VOWELS[vowelTo][i] * size, t + time * 0.8);
    b.Q.value = [7, 9, 10][i];
    g.gain.value = [1.6, 1, 0.45][i];
    o.connect(b).connect(g).connect(mix);
  });
  if (shake) {
    const l = c.createOscillator(), d = c.createGain();
    l.frequency.value = shake;
    d.gain.value = shakeDepth;
    mix.gain.value = 1 - shakeDepth / 2;
    l.connect(d).connect(mix.gain);
    l.start(t);
    l.stop(t + time);
  }
  mix.connect(env);
  if (breath) noise(c, env, t, { time, freq: 2400, q: 0.7, gain: breath, hold: time * 0.5 });
  o.start(t);
  o.stop(t + time + 0.02);
}

// Sanftes Säuseln: ein weicher Ton gleitet durch eine kleine Satzmelodie, die Silben gehen ineinander über.
const melody = (min, max) => { let n = 2; return Array.from({ length: Math.round(rnd(min, max)) }, () => { n = Math.max(0, Math.min(4, n + Math.round(rnd(-1.4, 1.4)))); return [-3, 0, 2, 4, 7][n]; }).concat(-5); };
function hum(c, out, t, { base, notes, beat = 0.18, gain = 0.4 }) {
  const env = c.createGain(), warm = c.createBiquadFilter(), mouth = c.createBiquadFilter(), sway = c.createOscillator(), depth = c.createGain();
  env.gain.value = 0;
  warm.frequency.value = 1150;
  warm.Q.value = 0.3;
  mouth.type = 'peaking';
  mouth.Q.value = 1.4;
  mouth.gain.value = 9;
  mouth.frequency.value = 500;
  mouth.connect(warm).connect(env).connect(out);
  sway.frequency.value = 5;
  depth.gain.value = 9;
  sway.connect(depth);
  const voices = [['triangle', 0, 0.8], ['sine', 5, 0.5]].map(([type, detune, level]) => {
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.detune.value = detune;
    o.frequency.value = base * 2 ** (notes[0] / 12);
    g.gain.value = level;
    depth.connect(o.detune);
    o.connect(g).connect(mouth);
    return o;
  });
  let at = t;
  for (const n of notes) {
    const d = beat * rnd(0.8, 1.25);
    for (const o of voices) o.frequency.setTargetAtTime(base * 2 ** (n / 12), at, 0.035);
    mouth.frequency.setTargetAtTime(rnd(380, 950), at, 0.045);
    env.gain.setTargetAtTime(gain * rnd(0.75, 1), at, 0.028);
    env.gain.setTargetAtTime(gain * 0.22, at + d * 0.62, 0.035);
    at += d;
  }
  env.gain.setTargetAtTime(0, at, 0.06);
  for (const o of [...voices, sway]) { o.start(t); o.stop(at + 0.5); }
}

const bell = (c, o, t, f, gain = 0.16, time = 0.9) => [[1, 1], [2.01, 0.45], [2.76, 0.28], [5.4, 0.12]].forEach(([k, g]) => tone(c, o, t, { from: f * k, time: time / Math.sqrt(k), gain: gain * g }));
const thump = (c, o, t, gain = 0.8, from = 130, to = 42, time = 0.18) => tone(c, o, t, { from, to, time, bend: time * 0.5, gain });

// Klatschende Menge: viele einzelne Hände mit eigener Tonhöhe
const crowd = (c, name, seconds, hands, shape) => buffer(c, name, seconds, (d, rate) => {
  for (let k = 0; k < hands; k++) {
    const x = Math.random();
    if (Math.random() > shape(x)) continue;
    const at = Math.floor(x * (d.length - rate * 0.05)), f = rnd(700, 1900) * Math.PI * 2 / rate, loud = rnd(0.03, 0.13);
    for (let i = 0; i < rate * 0.035; i++) d[at + i] += (Math.random() * 1.4 - 0.7 + Math.sin(i * f) * 0.6) * Math.exp(-i / rate * 190) * loud;
  }
}, 2);
function playBuffer(c, o, t, b, gain = 1) {
  const s = c.createBufferSource(), g = c.createGain();
  s.buffer = b;
  g.gain.value = gain;
  s.connect(g).connect(o);
  s.start(t);
}
const people = (n, fn) => { for (let i = 0; i < n; i++) fn(i % 2 ? rnd(190, 290) : rnd(105, 165), i % 2 ? 1.14 : 1, i); };

export const SOUNDS = {
  // Sendung
  jingle: STINGS.jingle,
  finale: STINGS.finale,
  shout: () => {}, // nur als Aufnahme: die Crew ruft „Sendepause!“
  cancelled: (c, o, t) => { tone(c, o, t, { from: 420, to: 38, time: 1.5, type: 'sawtooth', gain: 0.22, lowpass: 2600, lowpassTo: 200, hold: 0.9 }); thump(c, o, t + 1.35, 1, 90, 30, 0.6); noise(c, o, t + 1.4, { time: 1.2, freq: 5000, q: 0.4, gain: 0.12, hold: 0.8 }); },
  good: (c, o, t) => { bell(c, o, t, 1047); bell(c, o, t + 0.1, 1568); },
  bad: (c, o, t) => [[0, 311, 0.26], [0.3, 294, 0.26], [0.6, 277, 0.26], [0.9, 262, 0.95]].forEach(([d, f, time]) => { tone(c, o, t + d, { from: f, to: time > 0.5 ? f * 0.9 : f, time, hold: time * 0.6, attack: 0.03, type: 'sawtooth', gain: 0.16, lowpass: 500, lowpassTo: 1300 }); tone(c, o, t + d, { from: f / 2, to: time > 0.5 ? f * 0.45 : f / 2, time, hold: time * 0.6, attack: 0.03, type: 'triangle', gain: 0.16 }); }),
  beep: (c, o, t) => { tone(c, o, t, { from: 1000, time: 0.5, hold: 0.45, gain: 0.24 }); },

  // Bedienen
  click: (c, o, t) => { noise(c, o, t, { time: 0.02, freq: 3800, gain: 0.7 }); tone(c, o, t, { from: 320, to: 160, time: 0.05, gain: 0.35 }); noise(c, o, t + 0.07, { time: 0.015, freq: 2600, gain: 0.35 }); },
  lever: (c, o, t) => { noise(c, o, t, { time: 0.16, freq: 900, to: 2200, q: 4, gain: 0.4 }); thump(c, o, t + 0.15, 0.8, 210, 90, 0.12); noise(c, o, t + 0.15, { time: 0.05, freq: 2600, gain: 0.8 }); bell(c, o, t + 0.15, 420, 0.06, 0.3); },
  snip: (c, o, t) => { noise(c, o, t, { time: 0.07, freq: 3500, to: 7500, q: 5, gain: 0.8 }); noise(c, o, t + 0.08, { time: 0.03, freq: 5200, q: 2, gain: 1 }); bell(c, o, t + 0.08, 2900, 0.05, 0.16); },
  pickup: (c, o, t) => { tone(c, o, t, { from: 380, to: 760, time: 0.12, type: 'triangle', gain: 0.25 }); noise(c, o, t, { time: 0.09, freq: 1200, gain: 0.35 }); },
  slap: (c, o, t) => { noise(c, o, t, { time: 0.045, freq: 2100, q: 0.9, gain: 1.4 }); noise(c, o, t, { time: 0.09, freq: 420, q: 1.2, gain: 0.9 }); },
  thud: (c, o, t) => { noise(c, o, t, { time: 0.16, freq: 140, to: 80, q: 1.6, gain: 1.6 }); noise(c, o, t, { time: 0.04, freq: 900, q: 0.8, gain: 0.5 }); },
  clap: (c, o, t) => { noise(c, o, t, { time: 0.05, freq: 1250, q: 1.4, gain: 1.3 }); noise(c, o, t + 0.009, { time: 0.07, freq: 1900, q: 0.8, gain: 0.6 }); },
  rattle: (c, o, t) => { for (let i = 0; i < 9; i++) { noise(c, o, t + i * 0.13 + rnd(0, 0.04), { time: 0.05, freq: rnd(700, 1900), q: 6, gain: 0.9 }); tone(c, o, t + i * 0.13, { from: rnd(150, 230), time: 0.05, gain: 0.2, type: 'triangle' }); } },
  spray: (c, o, t) => { noise(c, o, t, { time: 1.4, freq: 5200, to: 2600, q: 0.5, gain: 0.55, attack: 0.04, hold: 0.9 }); noise(c, o, t, { time: 1.4, freq: 600, q: 0.7, gain: 0.3, attack: 0.05, hold: 0.8 }); },
  coffee: (c, o, t) => { noise(c, o, t, { time: 0.7, freq: 5200, q: 1, gain: 0.25, attack: 0.1, hold: 0.4 }); for (let i = 0; i < 9; i++) tone(c, o, t + 0.25 + i * 0.07, { from: rnd(260, 420), to: rnd(520, 800), time: 0.06, gain: 0.16 }); bell(c, o, t + 1, 1760, 0.1, 0.6); },
  step: (c, o, t) => { thump(c, o, t, 0.4, rnd(95, 120), 55, 0.07); noise(c, o, t + 0.012, { time: 0.05, freq: rnd(1500, 2300), q: 0.8, gain: 0.13 }); },

  // Pannen
  phrase: (c, o, t) => hum(c, o, t, { base: 147, notes: melody(6, 10), gain: 0.2 }),
  mumble: (c, o, t) => hum(c, o, t, { base: 156, notes: melody(3, 4), beat: 0.13, gain: 0.2 }),
  guest: (c, o, t) => hum(c, o, t, { base: 233, notes: melody(6, 10), beat: 0.17, gain: 0.18 }),
  rude: (c, o, t) => voice(c, o, t, { pitch: 92, to: 74, time: 0.16, vowel: 'a', vowelTo: 'o', gain: 0.9, breath: 0.2, shake: 38, size: 0.9 }),
  goat: (c, o, t) => { const p = rnd(350, 430); voice(c, o, t, { pitch: p * 0.9, to: p * 0.8, time: rnd(0.8, 1.15), vowel: 'e', vowelTo: 'ae', gain: 0.75, attack: 0.05, shake: rnd(8.5, 11), shakeDepth: 0.85, breath: 0.14, size: 1.12 }); },
  munch: (c, o, t) => { for (let i = 0; i < 4; i++) noise(c, o, t + i * 0.17, { time: 0.09, freq: rnd(900, 2100), to: 600, q: 2, gain: 0.55 }); },
  burp: (c, o, t) => voice(c, o, t, { pitch: 92, to: 58, time: 0.75, vowel: 'o', vowelTo: 'a', gain: 1, shake: 27, shakeDepth: 0.9, breath: 0.2, size: 0.72 }),
  tick: (c, o, t) => { noise(c, o, t, { time: 0.018, freq: 4200, q: 5, gain: 1.4 }); bell(c, o, t, 1900, 0.08, 0.07); },
  ring: (c, o, t) => { for (let i = 0; i < 26; i++) { bell(c, o, t + i * 0.055, i % 2 ? 1480 : 1865, 0.11, 0.16); noise(c, o, t + i * 0.055, { time: 0.012, freq: 5000, gain: 0.3 }); } },
  inhale: (c, o, t) => { voice(c, o, t, { pitch: 150, to: 260, time: 0.42, vowel: 'a', gain: 0.28, breath: 0.6, attack: 0.12 }); noise(c, o, t, { time: 0.45, freq: 700, to: 2600, q: 1.5, gain: 0.3, attack: 0.15 }); },
  sneeze: (c, o, t) => { voice(c, o, t, { pitch: 340, to: 130, time: 0.3, vowel: 'i', vowelTo: 'u', gain: 0.8, breath: 0.4, attack: 0.008 }); noise(c, o, t, { time: 0.5, freq: 5200, to: 900, q: 0.6, gain: 1.1 }); [0.42, 0.5, 0.63].forEach((d) => { noise(c, o, t + d, { time: 0.07, freq: 700, to: 260, q: 2, gain: 0.9 }); tone(c, o, t + d, { from: 420, to: 130, time: 0.08, gain: 0.25 }); }); },
  crackle: (c, o, t) => { noise(c, o, t, { time: 0.45, freq: 260, q: 0.6, gain: 0.3, attack: 0.08, hold: 0.25 }); for (let i = 0; i < 6; i++) noise(c, o, t + rnd(0, 0.4), { time: rnd(0.008, 0.03), freq: rnd(1200, 5200), q: 3, gain: rnd(0.3, 0.9) }); },
  bossStep: (c, o, t) => { thump(c, o, t, 1.1, 85, 34, 0.24); noise(c, o, t + 0.03, { time: 0.06, freq: 1500, q: 1, gain: 0.35 }); },
  door: (c, o, t) => { for (let i = 0; i < 26; i++) tone(c, o, t + i * 0.034 + rnd(0, 0.01), { from: 190 + i * 7 + rnd(-8, 8), time: 0.03, type: 'sawtooth', gain: 0.13, lowpass: 1900 }); thump(c, o, t + 0.95, 0.9, 120, 50, 0.2); },
  yawn: (c, o, t) => people(2, (p, size) => voice(c, o, t + rnd(0, 0.5), { pitch: p * 1.5, to: p * 0.75, time: rnd(1.3, 1.7), vowel: 'a', vowelTo: 'o', gain: 0.18, attack: 0.35, breath: 0.35, size })),
  snore: (c, o, t) => { voice(c, o, t, { pitch: 58, to: 76, time: 0.95, vowel: 'o', vowelTo: 'a', gain: 0.7, attack: 0.2, shake: 24, shakeDepth: 0.95, breath: 0.35, size: 0.8 }); noise(c, o, t + 1.1, { time: 0.7, freq: 2200, to: 700, q: 2.5, gain: 0.22, attack: 0.15 }); },
  flicker: (c, o, t) => { for (let i = 0; i < 7; i++) { const d = rnd(0, 0.8); noise(c, o, t + d, { time: 0.05, freq: 4200, q: 1, gain: 0.5 }); tone(c, o, t + d, { from: 100, time: 0.07, type: 'square', gain: 0.12, lowpass: 900 }); } },
  powerdown: (c, o, t) => { tone(c, o, t, { from: 310, to: 28, time: 1.5, type: 'sawtooth', gain: 0.28, lowpass: 1500, lowpassTo: 90, hold: 0.7 }); thump(c, o, t, 1); },
  powerup: (c, o, t) => { thump(c, o, t, 1); tone(c, o, t, { from: 40, to: 220, time: 0.9, bend: 0.7, type: 'sawtooth', gain: 0.2, lowpass: 200, lowpassTo: 1800, hold: 0.4 }); bell(c, o, t + 0.7, 1319, 0.1); },
  squeal: (c, o, t) => [0, 0.24].forEach((d) => voice(c, o, t + d, { pitch: rnd(560, 640), to: rnd(720, 900), time: 0.26, vowel: 'i', vowelTo: 'e', gain: 0.45, size: 1.2, shake: 7, shakeDepth: 0.3 })),
  quack: (c, o, t) => [0, 0.2].forEach((d) => voice(c, o, t + d, { pitch: 270, to: 200, time: 0.15, vowel: 'ae', gain: 0.8, breath: 0.1, shake: 60, shakeDepth: 0.5 })),

  // Miteinander
  dance: (c, o, t) => { for (let i = 0; i < 8; i++) { thump(c, o, t + i * 0.42, 0.5, 125, 48, 0.16); noise(c, o, t + i * 0.42 + 0.21, { time: 0.05, freq: 7500, type: 'highpass', gain: 0.18 }); tone(c, o, t + i * 0.42 + 0.21, { from: hz([57, 60, 64, 62][i % 4]), time: 0.16, type: 'triangle', gain: 0.22 }); } },
  five: (c, o, t) => { noise(c, o, t, { time: 0.06, freq: 1300, q: 1, gain: 1.8 }); thump(c, o, t, 0.4, 220, 110, 0.07); [0, 4, 7].forEach((n, i) => bell(c, o, t + 0.05 + i * 0.05, hz(79 + n), 0.1, 0.7)); },
  hiss: (c, o, t) => { noise(c, o, t, { time: 0.62, freq: 6200, q: 0.5, gain: 0.32, attack: 0.06, hold: 0.45 }); for (let i = 0; i < 5; i++) tone(c, o, t + rnd(0, 0.5), { from: rnd(240, 420), to: rnd(500, 800), time: 0.05, gain: 0.12 }); },
  stir: (c, o, t) => { for (const d of [0, 0.32]) { noise(c, o, t + d, { time: 0.26, freq: 700, to: 1300, q: 1.4, gain: 0.35, attack: 0.08, hold: 0.08 }); tone(c, o, t + d + 0.12, { from: 1250, time: 0.09, gain: 0.05 }); } },
  plop: (c, o, t) => { tone(c, o, t, { from: 190, to: 620, time: 0.11, gain: 0.5 }); noise(c, o, t + 0.09, { time: 0.22, freq: 1500, to: 600, q: 0.8, gain: 0.35 }); },
  servo: (c, o, t) => { tone(c, o, t, { from: 175, to: 190, time: 0.28, gain: 0.07, type: 'sawtooth' }); noise(c, o, t, { time: 0.26, freq: 950, q: 5, gain: 0.12, attack: 0.05, hold: 0.15 }); },
  // Rubriken
  kasse: (c, o, t) => { noise(c, o, t, { time: 0.09, freq: 1800, q: 2, gain: 0.6 }); thump(c, o, t + 0.1, 0.5, 180, 90, 0.08); bell(c, o, t + 0.13, 2093, 0.14, 0.8); bell(c, o, t + 0.19, 2637, 0.1, 0.7); },
  filmstart: (c, o, t) => { thump(c, o, t, 0.5, 200, 80, 0.08); for (let i = 0; i < 14; i++) noise(c, o, t + 0.08 + i * (0.09 - i * 0.003), { time: 0.02, freq: 2400, q: 3, gain: 0.5 }); },
  static: (c, o, t) => { noise(c, o, t, { time: 1.1, freq: 3200, q: 0.3, gain: 0.4, hold: 0.9 }); tone(c, o, t, { from: 90, time: 1.1, hold: 0.9, type: 'square', gain: 0.05, lowpass: 600 }); },

  // Umbau, Wetter, Quiz
  roll: (c, o, t) => { noise(c, o, t, { time: 0.4, freq: 210, q: 1.2, gain: 0.5, attack: 0.06, hold: 0.25 }); for (let i = 0; i < 3; i++) noise(c, o, t + i * 0.12 + rnd(0, 0.03), { time: 0.03, freq: rnd(900, 1500), q: 4, gain: 0.18 }); },
  curtain: (c, o, t) => { noise(c, o, t, { time: 0.75, freq: 1500, q: 0.7, gain: 0.35, attack: 0.12, hold: 0.35 }); for (let i = 0; i < 7; i++) noise(c, o, t + i * 0.085 + rnd(0, 0.03), { time: 0.025, freq: rnd(3200, 4600), q: 7, gain: 0.3 }); },
  lock: (c, o, t) => { thump(c, o, t, 0.8, 170, 70, 0.12); noise(c, o, t + 0.07, { time: 0.03, freq: 3000, q: 2, gain: 0.6 }); },
  rain: (c, o, t) => { noise(c, o, t, { time: 1.1, freq: 5200, q: 0.4, gain: 0.16, attack: 0.25, hold: 0.5 }); for (let i = 0; i < 6; i++) tone(c, o, t + rnd(0, 0.8), { from: rnd(900, 1700), to: rnd(400, 700), time: 0.04, gain: 0.06 }); },
  flakes: (c, o, t) => { for (let i = 0; i < 4; i++) noise(c, o, t + rnd(0, 0.35), { time: 0.05, freq: rnd(3500, 7000), q: 1.5, gain: 0.13 }); },
  wind: (c, o, t) => { noise(c, o, t, { time: 1.6, freq: 380, to: 820, q: 2.2, gain: 0.45, attack: 0.5, hold: 0.6 }); },
  thunder: (c, o, t) => { for (let i = 0; i < 9; i++) noise(c, o, t + i * 0.12, { time: 0.3, freq: rnd(130, 420), q: 1.6, gain: 0.7 * (1 - i / 11) }); thump(c, o, t, 0.9, 90, 32, 0.7); noise(c, o, t, { time: 0.12, freq: 2400, q: 1, gain: 0.3 }); },
  // Außenreporter
  street: (c, o, t) => { noise(c, o, t, { time: 2.6, freq: 240, to: 320, q: 0.6, gain: 0.3, attack: 0.9, hold: 0.8 }); for (let i = 0; i < 3; i++) tone(c, o, t + 0.5 + i * 0.09, { from: 4100, time: 0.05, gain: 0.018 }); },
  bus: (c, o, t) => { noise(c, o, t, { time: 5, freq: 120, to: 210, q: 0.8, gain: 1.1, attack: 1.9, hold: 1.2 }); tone(c, o, t, { from: 52, to: 74, time: 5, attack: 1.9, hold: 1.2, type: 'sawtooth', gain: 0.3, lowpass: 320 }); noise(c, o, t + 3.6, { time: 0.6, freq: 4200, to: 1800, q: 0.7, gain: 0.35, attack: 0.03 }); },
  rustle: (c, o, t) => { noise(c, o, t, { time: 0.26, freq: 2600, to: 1300, q: 0.5, gain: 0.35, attack: 0.08, hold: 0.05 }); }, // einmal Stoff
  hallway: (c, o, t) => { tone(c, o, t, { from: 100, time: 5, attack: 0.7, hold: 3.3, type: 'sawtooth', gain: 0.035, lowpass: 900 }); noise(c, o, t, { time: 5, freq: 320, q: 0.7, gain: 0.12, attack: 0.7, hold: 3.3 }); },
  doorbrown: (c, o, t) => { noise(c, o, t, { time: 0.05, freq: 2300, q: 2, gain: 0.4 }); noise(c, o, t + 0.11, { time: 0.04, freq: 1500, q: 2, gain: 0.3 }); thump(c, o, t + 0.16, 0.7, 120, 55, 0.3); noise(c, o, t + 0.16, { time: 0.3, freq: 340, q: 1, gain: 0.3 }); },
  crowdin: (c, o, t) => { noise(c, o, t, { time: 6, freq: 430, q: 0.8, gain: 0.2, attack: 1, hold: 4 }); for (let i = 0; i < 26; i++) thump(c, o, t + rnd(0.2, 5.6), rnd(0.08, 0.2), rnd(110, 170), 60, 0.1); for (let i = 0; i < 14; i++) noise(c, o, t + rnd(0.2, 5.6), { time: 0.14, freq: rnd(1800, 3600), q: 0.6, gain: 0.07, attack: 0.04 }); for (let i = 0; i < 3; i++) noise(c, o, t + rnd(0.5, 5.2), { time: 0.05, freq: rnd(700, 1100), q: 3, gain: 0.3 }); },
  toss: (c, o, t) => { noise(c, o, t, { time: 0.38, freq: 450, to: 2200, q: 1.1, gain: 0.45, attack: 0.16, hold: 0.04 }); },
  buzzer: (c, o, t) => { tone(c, o, t, { from: 196, time: 0.38, hold: 0.3, type: 'square', gain: 0.13, lowpass: 1500 }); tone(c, o, t, { from: 247, time: 0.38, hold: 0.3, type: 'square', gain: 0.1, lowpass: 1500 }); },

  // Bewegung
  land: (c, o, t) => { thump(c, o, t, 0.7, 110, 45, 0.12); noise(c, o, t + 0.01, { time: 0.09, freq: 700, q: 0.7, gain: 0.3 }); },
  seat: (c, o, t) => { thump(c, o, t + 0.06, 0.5, 130, 60, 0.12); noise(c, o, t, { time: 0.22, freq: 500, to: 900, q: 7, gain: 0.3, attack: 0.04 }); },

  // Publikum
  cheer: (c, o, t) => { playBuffer(c, o, t, crowd(c, 'cheer', 3.2, 420, (x) => Math.min(1, x * 9) * (1 - x) ** 0.8), 1.5); people(7, (p, size) => voice(c, o, t + rnd(0, 0.35), { pitch: p * 1.25, to: p * rnd(1.4, 1.7), time: rnd(0.7, 1.3), vowel: 'e', vowelTo: 'a', gain: 0.1, size })); },
  ovation: (c, o, t) => { playBuffer(c, o, t, crowd(c, 'ovation', 5.5, 1150, (x) => Math.min(1, x * 12) * Math.min(1, (1 - x) * 2.6)), 1.7); people(14, (p, size) => voice(c, o, t + rnd(0, 1.6), { pitch: p * 1.3, to: p * rnd(1.4, 1.9), time: rnd(0.8, 1.6), vowel: 'u', vowelTo: 'a', gain: 0.1, size })); },
  laugh: (c, o, t) => people(9, (p, size) => { const start = rnd(0, 0.4), n = 4 + Math.floor(rnd(0, 5)), gap = rnd(0.15, 0.2); for (let k = 0; k < n; k++) voice(c, o, t + start + k * gap, { pitch: p * (1.35 - k * 0.04), to: p * (1.15 - k * 0.04), time: 0.13, vowel: 'a', gain: 0.17 * (1 - k / n * 0.5), breath: 0.3, size }); }),
  gasp: (c, o, t) => people(9, (p, size) => voice(c, o, t + rnd(0, 0.12), { pitch: p * 1.3, to: p * 0.85, time: rnd(0.7, 1), vowel: 'o', vowelTo: 'u', gain: 0.13, attack: 0.08, breath: 0.12, size })),
  murmur: (c, o, t) => people(3, (p, size) => { for (let k = 0; k < 4; k++) voice(c, o, t + rnd(0, 1.6), { pitch: p, to: p * rnd(0.85, 1.1), time: rnd(0.1, 0.22), vowel: 'aeou'[k], gain: 0.05, size }); }),
  heartbeat: (c, o, t) => { thump(c, o, t, 0.9, 62, 36, 0.16); thump(c, o, t + 0.2, 0.6, 56, 34, 0.18); },
};

// ---------- Mischpult ----------
let ctx, master, reverb, music, musicTone, duck, recordings = {};
const saved = (key, or) => Number(localStorage.getItem(key) ?? or);
let volume = saved('volume', 60), musicVolume = saved('music', 35);
const ear = { x: 0, z: 0, yaw: 0, room: 'studio' };

export const audio = () => ctx;
export const getVolume = () => volume;
export function setVolume(v) { volume = v; localStorage.setItem('volume', v); if (master) master.gain.value = v / 100; }
export const getMusic = () => musicVolume;
export function setMusicVolume(v) { musicVolume = v; localStorage.setItem('music', v); if (music) music.gain.value = v / 100; }

// Nachhall eines mittelgroßen, gedämpften Studios
export function createReverb(c) {
  const r = c.createConvolver();
  r.buffer = buffer(c, 'room', 1.3, (d, rate) => {
    let low = 0;
    for (let i = 0; i < d.length; i++) {
      const s = i / rate;
      low += ((Math.random() * 2 - 1) - low) * (0.75 - Math.min(0.6, s)); // hohe Töne verklingen zuerst
      d[i] = low * Math.exp(-s * 5) * Math.min(1, s * 120);
    }
  }, 2);
  return r;
}

// Browser erlauben Ton erst nach einem Klick, deshalb beim Beitreten aufrufen
export function unlock() { loadSounds(); ctx.resume(); }

// Laden geht schon vorher, der Ton bleibt bis zum Klick angehalten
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
  prepare(ctx);
  loadRecordings();
  loadSpeech();
}

// recordings/list.json: { "goat": [{ "file": "goat-1.wav", "rate": 1, "gain": 1 }] }. Bei mehreren wird gewürfelt.
export async function loadRecordings() {
  const list = await fetch(new URL('recordings/list.json', import.meta.url), { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  const next = {};
  await loadAll('recordings', Object.entries(list).flatMap(([name, takes]) => takes.map(async (take) => {
    try {
      const data = await fetch(new URL(`recordings/${take.file}`, import.meta.url), { cache: 'no-cache' }).then((r) => r.arrayBuffer());
      (next[name] ??= []).push({ ...take, buffer: await ctx.decodeAudioData(data) });
    } catch { console.warn(`Aufnahme fehlt: ${take.file}`); }
  })));
  recordings = next;
  applause(ctx); // schon jetzt rechnen, sonst ruckelt es beim ersten Jubel
}

// Spielt eine Aufnahme und liefert ihre Dauer in Sekunden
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
  if (all.length > 1 && i === lastTake[name]) i = (i + 1) % all.length; // nie zweimal dieselbe hintereinander
  lastTake[name] = i;
  return all[i];
}

// Klatschender Saal aus den aufgenommenen Klatschern: jeder hat sein eigenes Tempo, seine Tonhöhe und Lautstärke
const applause = (c) => recordings.clap ? buffer(c, 'applause', 9, (d, rate) => {
  for (let p = 0; p < 34; p++) {
    const src = recordings.clap[p % recordings.clap.length].buffer.getChannelData(0), speed = rnd(0.8, 1.25), gap = rnd(0.19, 0.29) * rate, loud = rnd(0.25, 1);
    for (let at = rnd(0, 0.45) * rate; at < d.length - rate * 0.4; at += gap * rnd(0.92, 1.08)) for (let i = 0, a = Math.floor(at); i * speed < src.length && a + i < d.length; i++) d[a + i] += src[Math.floor(i * speed)] * loud;
  }
  const level = 0.055 / Math.sqrt(d.reduce((sum, x) => sum + x * x, 0) / d.length);
  for (let i = 0; i < d.length; i++) d[i] *= level;
}, 2) : crowd(c, 'ovation', 5.5, 1150, (x) => Math.min(1, x * 12) * Math.min(1, (1 - x) * 2.6));
const HANDS = { ovation: [1, 8], cheer: [0.65, 3] }; // unter diese Aufnahmen wird geklatscht: Lautstärke, Sekunden

// Die Musik macht Platz: ein wenig für Sprache, deutlich für Hinweise und Einspieler. [Pegel, Sekunden]
const DUCK = { meme: [0.35], speech: [0.6], jingle: [0, 1.5], finale: [0, 4], phrase: [0.78, 1.6], guest: [0.78, 1.6], mumble: [0.7, 0.7], rude: [0.35, 0.5], beep: [0.35, 0.5], goat: [0.6, 0.9], squeal: [0.65], inhale: [0.55, 0.6], sneeze: [0.35, 1], ring: [0.35, 1.5], bossStep: [0.4, 0.7], flicker: [0.4, 1], ovation: [0.6, 4], burp: [0.45, 0.8], shout: [0.4, 1], tick: [0.75, 0.3] };
let duckUntil = 0, duckLevel = 1;
function makeRoom(name, t, length) {
  const [level, time = length] = DUCK[name] ?? [];
  if (level === undefined || (t < duckUntil && level > duckLevel)) return;
  duckLevel = level;
  duckUntil = t + time;
  duck.gain.cancelScheduledValues(t);
  duck.gain.setTargetAtTime(level, t, 0.04);
  duck.gain.setTargetAtTime(1, duckUntil, 0.25);
}

export function listen(x, z, yaw, room) {
  Object.assign(ear, { x, z, yaw, room });
  // Die Studiomusik kommt aus der Halle und klingt nebenan dumpf
  musicTone?.frequency.setTargetAtTime(room === 'studio' ? 16_000 : 520, ctx.currentTime, 0.12);
}

// Ein Platz im Raum: ohne Ort direkt am Ohr, mit Ort { x, z, room } nach Entfernung, Richtung und durch die Wand gedämpft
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

let breath = null;
// Jingle und Schlussfanfare gehören zur Musik: Sie hängen am selben Regler und sind nicht lauter als die Band
const STING = { jingle: 0.8, finale: 0.85 };
// Liefert die Dauer in ms, wenn eine Aufnahme läuft, sonst 0
export function play(name, at, gain = 1) {
  if (ctx?.state !== 'running' || volume <= 0) return 0;
  if (STING[name]) gain *= STING[name] * musicVolume / 100;
  const { out, close } = channel(at, gain), t = ctx.currentTime + 0.012;
  let time = 0;
  if (recordings[name]) time = playTake(ctx, out, t, name, takeOf(name)); else SOUNDS[name]?.(ctx, out, t); // die meisten Emotes gibt es nur gesprochen
  if (time && HANDS[name]) {
    const hands = ctx.createGain(), [loud, seconds] = HANDS[name];
    hands.gain.setValueAtTime(loud, t);
    hands.gain.setTargetAtTime(0, t + seconds * 0.65, seconds * 0.12); // wird zum Ende dünner
    hands.connect(out);
    playBuffer(ctx, hands, t, applause(ctx));
  }
  if (name === 'inhale') breath = out;
  if (name === 'sneeze') breath?.gain.setTargetAtTime(0, t, 0.02); // der Anlauf bricht ab
  makeRoom(name, t, time || 0.5);
  setTimeout(close, Math.max(9500, time * 1000 + 500));
  return time * 1000;
}

// ---------- Soundboard: je Spieler nur ein Spruch, ein neuer bricht den alten ab ----------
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

// ---------- Gesprochene Texte: speech/lines.json, vorab erzeugt mit audio-workshop/audio.sh ----------
let lines = {}, mouth = null;
async function loadSpeech() {
  const get = (file) => fetch(new URL(`speech/${file}`, import.meta.url), { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(file); return r; });
  const all = await get('lines.json').then((r) => r.json()).catch(() => ({}));
  await loadAll('speech', Object.entries(all).flatMap(([pool, list]) => list.map(async (line, i) => {
    try { (lines[pool] ??= [])[i] = { ...line, buffer: await ctx.decodeAudioData(await (await get(`${pool}-${i + 1}.mp3`)).arrayBuffer()) }; } catch { console.warn(`Text fehlt: ${pool}-${i + 1}`); }
  })));
}
// Satz i aus einer Gruppe (zählt im Kreis), undefined, wenn es ihn nicht gibt
export const lineOf = (pool, i) => lines[pool]?.[i % lines[pool].length];
// Auf der Bühne spricht immer nur einer. skip = Anfang überspringen, in Sekunden. Liefert die Dauer in ms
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
// Zuruf aus der Crew, darf durcheinandergehen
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
// Der Piepton überdeckt, was gerade gesagt wird
export function bleep(seconds = 0.6) {
  mouth?.lips.gain.setTargetAtTime(0, ctx.currentTime, 0.005);
  mouth?.lips.gain.setTargetAtTime(1, ctx.currentTime + seconds, 0.01);
}

// ---------- Studiomusik: jeder Teil der Sendung hat sein eigenes Stück ----------
let playing = null, current = null, nextStep = 0, rush = 0;
const places = SONGS.map(() => 0); // nach einer Unterbrechung geht es am Taktanfang weiter
const bandGain = () => (SONGS[playing].level ?? 1) * 0.9;

// index = Stück, null = Stille. wait = Sekunden bis zum Einsatz, etwa bis der Jingle vorbei ist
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
  current = { gain, wet, band: createBand(ctx, gain, room) };
  current.band.rush(rush);
  places[index] = index === CLIP ? 0 : Math.floor(places[index] / 16) * 16; // jeder Film beginnt mit dem Hook
  nextStep = ctx.currentTime + wait;
}
// Alle Stücke wieder von vorn, zu Beginn einer Sendung
export const rewind = () => places.fill(0);
export const songPlace = () => (playing === null ? 0 : places[playing]);
// Schläge der laufenden Musik, zum Jonglieren. Ohne Musik zählt die Uhr im selben Tempo weiter
export const beat = () => (playing !== null && ctx?.state === 'running' ? (places[playing] - (nextStep - ctx.currentTime) * SONGS[playing].bpm / 15) / 4 : performance.now() / 625);
// 0 = ruhig, 1 = Hektik: Schlagwerk und Clavinet steigen ein
export function setRush(x) { if (x === rush) return; rush = x; current?.band.rush(x); }

setInterval(() => {
  if (!current || ctx.state !== 'running') return;
  if (nextStep < ctx.currentTime) nextStep = ctx.currentTime + 0.05; // nach einer Pause nicht alles nachholen
  const ahead = document.hidden ? 1.6 : 0.3; // im Hintergrund weckt der Browser uns nur einmal pro Sekunde
  while (nextStep < ctx.currentTime + ahead) {
    if (musicVolume > 0) current.band.step(SONGS[playing], places[playing], nextStep);
    places[playing]++;
    nextStep += 15 / SONGS[playing].bpm;
  }
}, 80);
