// Die Studioband. Jeder Ton wird einmal ausgerechnet, gemerkt und dann nur noch abgespielt.
// Alle Stücke teilen ein Thema aus vier Tönen: „Sen-de-pau-se“ (Quinte, Terz, Sekunde, Grundton).
const TAU = Math.PI * 2;
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
const NAMES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pitchClass = (s) => (NAMES[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? 11 : 0)) % 12;
const midi = (s) => pitchClass(s) + 12 * (Number(s.at(-1)) + 1);
let seed = 7;
const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // immer gleich gewürfelt

// ---------- Instrumente ----------
// Summe gedämpfter Schwingungen: Saiten, Stäbe, Glocken. list = [[Vielfaches, Stärke, Abklingen pro Sekunde]]
function partials(d, rate, f, list) {
  for (const [k, amp, decay] of list) {
    const w = TAU * f * k / rate;
    if (w > 2.8) continue;
    const r = Math.exp(-decay / rate), a = 2 * r * Math.cos(w), b = r * r;
    let y1 = 0, y2 = -amp * Math.sin(w) / r;
    for (let i = 0; i < d.length; i++) { const y = a * y1 - b * y2; y2 = y1; y1 = y; d[i] += y; }
  }
}
// Gezupfte Saite: at = Zupfstelle, bright = wie langsam die Obertöne abfallen
const string = (n, at, bright, decay, damp) => Array.from({ length: n }, (_, i) => { const k = i + 1; return [k * Math.sqrt(1 + 0.00012 * k * k), Math.sin(Math.PI * k * at) / k ** bright, decay + damp * k ** 1.5]; });
const noiseBurst = (d, rate, gain, decay, smooth = 0) => { let low = 0; for (let i = 0; i < d.length; i++) { low += (chance() * 2 - 1 - low) * (1 - smooth); d[i] += low * gain * Math.exp(-i / rate * decay); } };
const drive = (d, amount) => { const top = Math.tanh(amount); for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] * amount) / top; };
// Bläser: je lauter, desto mehr Obertöne. players = Verstimmung der Musiker, odd = nur ungerade Obertöne (Klarinette)
function blow(d, rate, f, { players = [0], bright, soft = 0, attack = 0.03, vibrato = 0.004, speed = 5.3, air = 0, odd = false, bend = 0.02 }) {
  let low = 0;
  players.forEach((cents, p) => {
    let phase = chance(), late = p * 0.006;
    for (let i = 0; i < d.length; i++) {
      const s = Math.max(0, i / rate - late), up = 1 - Math.exp(-s / attack);
      const sway = 1 + vibrato * Math.min(1, Math.max(0, s - 0.18) * 4) * Math.sin(TAU * speed * s + p * 2);
      phase += f * 2 ** (cents / 1200) * sway * (1 - bend * Math.exp(-s / 0.03)) / rate;
      const x = TAU * phase, sin = Math.sin(x), cos = Math.cos(x), r = Math.min(0.93, bright * up * (1 - soft + soft * Math.exp(-s * 5)));
      const saw = (q) => q * sin / (1 - 2 * q * cos + q * q);
      d[i] += (odd ? (saw(r) - saw(-r)) / 2 : saw(r)) / Math.max(0.12, r) * up / players.length;
    }
  });
  if (air) for (let i = 0; i < d.length; i++) { low += (chance() * 2 - 1 - low) * 0.35; d[i] += low * air * (0.4 + Math.exp(-i / rate * 25)); }
}

// Frequenzmodulation wie im DX7: ein Sinus verbiegt den anderen. ratio = Tonhöhe des Verbiegers, depth = Glanz, dull = wie schnell er verfliegt
function fm(d, rate, f, ratio, depth, dull, decay, gain) {
  const w = TAU * f / rate;
  if (w * ratio > 2.8) return;
  for (let i = 0; i < d.length; i++) { const s = i / rate; d[i] += Math.sin(w * i + depth * Math.exp(-dull * s) * Math.sin(w * ratio * i)) * Math.exp(-decay * s) * Math.min(1, s * 500) * gain; }
}

// time = Länge in Sekunden, ring = klingt aus statt mit der Note zu enden, group = Bereich im Mischpult
const INSTRUMENTS = {
  bass: { time: 1.6, level: 0.42, make: (d, r, f) => { partials(d, r, f, string(18, 0.21, 1.15, 1.6, 0.22)); noiseBurst(d, r, 0.12, 180, 0.6); drive(d, 1.4); } },
  upright: { time: 1.4, level: 0.55, make: (d, r, f) => { partials(d, r, f, string(12, 0.32, 1.35, 2.6, 0.5)); noiseBurst(d, r, 0.25, 90, 0.85); } },
  rhodes: { time: 2.8, level: 0.115, ring: 0.16, pan: 0.16, send: 0.24, sway: 4.6, make: (d, r, f) => { partials(d, r, f, [[1, 1, 1.4], [1.003, 0.35, 1.2], [2, 0.32, 3], [3, 0.14, 5], [4, 0.05, 8], [7.1, 0.16, 16], [12.3, 0.05, 30]]); drive(d, 1.1); } },
  vibes: { time: 3, level: 0.27, ring: 0.5, pan: -0.14, send: 0.34, sway: 5.6, make: (d, r, f) => partials(d, r, f, [[1, 1, 1.1], [4, 0.24, 3.4], [10.1, 0.09, 18]]) },
  marimba: { time: 0.9, level: 0.27, ring: 0.5, pan: 0.2, send: 0.18, make: (d, r, f) => { partials(d, r, f, [[1, 1, 7], [3.93, 0.3, 20], [9.2, 0.12, 50]]); noiseBurst(d, r, 0.15, 260, 0.5); } },
  pizz: { time: 0.7, level: 0.3, ring: 0.4, pan: -0.24, send: 0.3, make: (d, r, f) => { for (const c of [0.997, 1, 1.004]) partials(d, r, f * c, string(9, 0.27, 1.4, 9, 1.1).map(([k, a, q]) => [k, a * 0.45, q])); noiseBurst(d, r, 0.1, 140, 0.7); } },
  guitar: { time: 0.5, level: 0.3, ring: 0.03, pan: -0.42, send: 0.1, make: (d, r, f) => { partials(d, r, f, string(16, 0.12, 0.75, 6, 0.3)); noiseBurst(d, r, 0.2, 200, 0.3); } },
  nylon: { time: 1.5, level: 0.21, ring: 0.18, pan: 0.3, send: 0.2, make: (d, r, f) => { partials(d, r, f, string(14, 0.3, 1.25, 2.4, 0.42)); noiseBurst(d, r, 0.1, 150, 0.7); } },
  clav: { time: 0.7, level: 0.15, ring: 0.02, pan: 0.45, send: 0.08, make: (d, r, f) => { partials(d, r, f, string(22, 0.08, 0.55, 5, 0.22)); drive(d, 1.6); } },
  organ: { time: 3, level: 0.09, pan: 0.26, send: 0.24, sway: 6.4, make: (d, r, f) => { for (const [k, a] of [[0.5, 0.7], [1.5, 0.45], [1, 1], [2, 0.6], [3, 0.25], [4, 0.2], [8, 0.08]]) { let p = chance(); for (let i = 0; i < d.length; i++) { const s = i / r; p += f * k * (1 + 0.0022 * Math.sin(TAU * 6.4 * s)) / r; d[i] += a * Math.sin(TAU * p) * Math.min(1, s * 180) * 0.6; } } noiseBurst(d, r, 0.3, 400, 0.2); drive(d, 0.8); } },
  brass: { time: 2.4, level: 0.46, pan: -0.06, send: 0.22, make: (d, r, f) => blow(d, r, f, { players: [-7, 0, 8], bright: 0.84, soft: 0.16, attack: 0.022 }) },
  mute: { time: 2.8, level: 0.36, pan: -0.1, send: 0.34, make: (d, r, f) => blow(d, r, f, { bright: 0.72, soft: 0.1, attack: 0.035, vibrato: 0.007, air: 0.05 }) },
  tuba: { time: 1.6, level: 0.34, send: 0.1, make: (d, r, f) => blow(d, r, f, { bright: 0.62, soft: 0.35, attack: 0.03, vibrato: 0.002, air: 0.04, bend: 0.05 }) },
  clarinet: { time: 2, level: 0.3, pan: 0.08, send: 0.22, make: (d, r, f) => blow(d, r, f, { bright: 0.68, attack: 0.02, vibrato: 0.005, air: 0.04, odd: true }) },
  // Synthesizer wie 1985
  synth: { time: 2.4, level: 0.48, ring: 0.1, pan: 0.06, send: 0.36, make: (d, r, f) => { blow(d, r, f, { players: [-11, 0, 12], bright: 0.76, soft: 0.3, attack: 0.012, vibrato: 0.005, speed: 5.6, bend: 0.004 }); const under = new Float32Array(d.length); blow(under, r, f / 2, { players: [-5, 6], bright: 0.55, soft: 0.4, attack: 0.012, vibrato: 0, bend: 0 }); for (let i = 0; i < d.length; i++) d[i] += under[i] * 0.45; } },
  fanfare: { time: 1.6, level: 0.15, ring: 0.08, pan: -0.2, send: 0.4, make: (d, r, f) => blow(d, r, f, { players: [-13, -4, 5, 14], bright: 0.82, soft: 0.45, attack: 0.02, vibrato: 0, bend: 0.006 }) },
  strings: { time: 3, level: 0.075, ring: 0.3, pan: -0.12, send: 0.5, sway: 0.7, make: (d, r, f) => blow(d, r, f, { players: [-18, -6, 7, 17], bright: 0.68, soft: 0.2, attack: 0.14, vibrato: 0.003, bend: 0 }) },
  epiano: { time: 2.2, level: 0.1, ring: 0.14, pan: 0.3, send: 0.34, sway: 1.1, make: (d, r, f) => { fm(d, r, f * 0.9985, 1, 1.1, 2.4, 1.8, 0.8); fm(d, r, f * 1.0015, 1, 0.8, 2, 1.8, 0.7); fm(d, r, f, 14, 0.7, 22, 5, 0.35); } },
  glass: { time: 2.6, level: 0.24, ring: 0.45, pan: 0.24, send: 0.5, make: (d, r, f) => { fm(d, r, f, 1, 0.4, 2, 2.2, 0.8); fm(d, r, f * 1.002, 3.5, 1.3, 4.5, 2.6, 0.6); } },
  synthbass: { time: 1, level: 0.21, ring: 0.03, make: (d, r, f) => { blow(d, r, f, { players: [-6, 6], bright: 0.82, soft: 0.6, attack: 0.003, vibrato: 0, bend: 0 }); fm(d, r, f, 1, 1.6, 14, 3, 0.8); drive(d, 1.5); } },
  flute: { time: 2.8, level: 0.33, pan: -0.08, send: 0.36, make: (d, r, f) => blow(d, r, f, { bright: 0.26, attack: 0.045, vibrato: 0.007, speed: 5, air: 0.13, bend: 0.01 }) },
};

const metal = [2.0, 3.01, 4.16, 5.43, 6.79, 8.21];
const cymbal = (d, rate, base, decay, hiss) => { for (const k of metal) partials(d, rate, base * k * (1 + chance() * 0.02), [[1, 0.13, decay], [1.47, 0.1, decay * 1.2]]); const n = new Float32Array(d.length); noiseBurst(n, rate, hiss, decay); let last = 0; for (let i = 0; i < d.length; i++) { d[i] += n[i] - last; last = n[i]; } };
const drum = (d, rate, from, to, drop, decay, gain) => { let p = 0; for (let i = 0; i < d.length; i++) { const s = i / rate; p += (to + (from - to) * Math.exp(-s * drop)) / rate; d[i] += Math.sin(TAU * p) * Math.exp(-s * decay) * gain; } };
const DRUMS = {
  kick: { time: 0.4, level: 0.5, make: (d, r) => { drum(d, r, 170, 50, 38, 11, 1); noiseBurst(d, r, 0.3, 320, 0.5); drive(d, 1.5); } },
  snare: { time: 0.35, level: 0.62, send: 0.16, takes: 3, make: (d, r) => { drum(d, r, 260, 185, 40, 22, 0.7); noiseBurst(d, r, 0.75, 19, 0.15); partials(d, r, 331, [[1, 0.2, 28]]); drive(d, 1.3); } },
  gated: { time: 0.34, level: 0.5, send: 0.3, takes: 2, make: (d, r) => { drum(d, r, 240, 170, 40, 16, 0.8); const n = new Float32Array(d.length); noiseBurst(n, r, 0.95, 3, 0.45); for (let i = 0; i < d.length; i++) d[i] += n[i] * (i / r < 0.22 ? 1 : Math.max(0, 1 - (i / r - 0.22) * 40)); drive(d, 1.4); } },
  brush: { time: 0.4, level: 0.42, pan: 0.12, send: 0.2, takes: 3, make: (d, r) => { noiseBurst(d, r, 1, 14, 0.45); for (let i = 0; i < d.length; i++) d[i] *= Math.min(1, i / r * 40); } },
  hat: { time: 0.09, level: 0.5, pan: 0.32, takes: 4, make: (d, r) => cymbal(d, r, 1900, 65, 0.7) },
  open: { time: 0.45, level: 0.36, pan: 0.32, takes: 2, make: (d, r) => cymbal(d, r, 1900, 10, 0.7) },
  ride: { time: 1.3, level: 0.42, pan: 0.38, send: 0.08, takes: 2, make: (d, r) => { cymbal(d, r, 1350, 4.5, 0.16); partials(d, r, 3150, [[1, 0.35, 9], [1.71, 0.2, 13]]); } },
  crash: { time: 2.4, level: 0.55, pan: -0.3, send: 0.2, make: (d, r) => cymbal(d, r, 1100, 2.6, 0.75) },
  tom: { time: 0.5, level: 0.5, pan: -0.2, send: 0.12, make: (d, r) => { drum(d, r, 210, 125, 22, 9, 1); noiseBurst(d, r, 0.2, 120, 0.6); } },
  floor: { time: 0.6, level: 0.5, pan: 0.2, send: 0.12, make: (d, r) => { drum(d, r, 140, 78, 20, 7, 1); noiseBurst(d, r, 0.2, 120, 0.7); } },
  rim: { time: 0.08, level: 0.5, pan: -0.18, send: 0.22, make: (d, r) => partials(d, r, 1, [[1720, 0.8, 75], [2510, 0.4, 100], [480, 0.5, 80]]) },
  block: { time: 0.12, level: 0.42, pan: 0.34, send: 0.2, make: (d, r) => partials(d, r, 1, [[980, 0.9, 42], [1510, 0.35, 60]]) },
  bell: { time: 0.3, level: 0.16, pan: -0.36, send: 0.08, make: (d, r) => { partials(d, r, 1, [[562, 0.8, 14], [845, 0.7, 16], [1690, 0.3, 24]]); drive(d, 1.8); } },
  shaker: { time: 0.12, level: 0.42, pan: -0.38, takes: 4, make: (d, r) => { cymbal(d, r, 2600, 38, 0.8); for (let i = 0; i < d.length; i++) d[i] *= Math.min(1, i / r * 55); } },
  tamb: { time: 0.2, level: 0.42, pan: -0.45, takes: 3, make: (d, r) => { cymbal(d, r, 2900, 24, 0.5); cymbal(d, r, 2350, 40, 0.3); } },
  conga: { time: 0.35, level: 0.27, pan: -0.3, send: 0.16, make: (d, r) => { drum(d, r, 260, 218, 60, 13, 1); noiseBurst(d, r, 0.2, 200, 0.5); } },
  tumba: { time: 0.45, level: 0.27, pan: -0.22, send: 0.16, make: (d, r) => { drum(d, r, 190, 158, 60, 10, 1); noiseBurst(d, r, 0.2, 200, 0.6); } },
  clap: { time: 0.25, level: 0.65, pan: 0.1, send: 0.24, takes: 2, make: (d, r) => { const n = new Float32Array(d.length); noiseBurst(n, r, 1, 0, 0.3); let low = 0; for (let i = 0; i < d.length; i++) { const s = i / r; low += (n[i] - low) * 0.12; d[i] = (n[i] - low) * (Math.exp(-s * 26) * 0.5 + [0, 0.011, 0.021].reduce((a, x) => a + (s > x ? Math.exp(-(s - x) * 230) : 0), 0)); } } },
};

const cache = new Map(), RATE = 32_000;
// Nur jeder dritte Halbton wird gerechnet, die Nachbarn entstehen durch Abspieltempo
const nearest = (n) => Math.round(n / 3) * 3;
function sample(c, name, n = 0) {
  const key = `${name}${n}`;
  let b = cache.get(key);
  if (!b) {
    const i = INSTRUMENTS[name] ?? DRUMS[name], rate = INSTRUMENTS[name] ? RATE : 44_100, d = new Float32Array(Math.ceil(i.time * rate));
    i.make(d, rate, hz(n));
    let top = 0;
    for (const x of d) top = Math.max(top, Math.abs(x));
    const fade = rate * 0.02;
    for (let k = 0; k < d.length; k++) d[k] *= Math.min(1, (d.length - k) / fade) / top;
    b = c.createBuffer(1, d.length, rate);
    b.copyToChannel(d, 0);
    cache.set(key, b);
  }
  return b;
}

// Ein einzelner Ton. out = Ziel, n = Tonhöhe, time = Notenlänge in Sekunden, power = Anschlag
export function note(c, out, name, n, t, time, power = 1) {
  const inst = INSTRUMENTS[name], i = inst ?? DRUMS[name], s = c.createBufferSource(), g = c.createGain();
  const base = inst ? nearest(n) : Math.floor(chance() * (i.takes ?? 1));
  s.buffer = sample(c, name, base);
  s.playbackRate.value = inst ? 2 ** ((n - base) / 12) : 1;
  g.gain.value = i.level * power;
  s.connect(g).connect(out);
  s.start(t);
  if (inst) {
    const release = i.ring ?? 0.045;
    g.gain.setValueAtTime(i.level * power, t + time);
    g.gain.setTargetAtTime(0, t + time, release);
    s.stop(t + time + release * 6);
  }
}

// ---------- Noten lesen ----------
// Akkorde: „Am7“, zwei je Takt mit Komma
// Spannungsakkorde ohne Grundton, den spielt der Bass. So reiben sich keine Halbtöne
const KINDS = { '': [0, 4, 7], 6: [0, 4, 7, 9], m: [0, 3, 7], m6: [0, 3, 7, 9], m7: [0, 3, 7, 10], maj7: [4, 7, 11, 14], 7: [0, 4, 7, 10], 9: [0, 4, 10, 14], '7b9': [4, 7, 10, 13], dim7: [0, 3, 6, 9], add9: [0, 4, 7, 14], sus9: [5, 7, 10, 14] };
function chord(text) {
  const [, root, kind] = text.match(/^([A-G][#b]?)(.*)$/);
  if (!KINDS[kind]) throw new Error(`Akkord unbekannt: ${text}`);
  return { root: pitchClass(root), notes: KINDS[kind] };
}
const chords = (text) => text.split('|').map((bar) => { const two = bar.trim().split(',').map(chord); return [two[0], two[1] ?? two[0]]; });
// Alle Akkordtöne landen im selben Fenster ab „from“, dadurch bewegen sich die Stimmen kaum
const voicing = ({ root, notes }, from) => notes.map((n) => from + (((root + n - from) % 12) + 12) % 12);
// Melodie: „G4:2“ = Ton und Länge in Sechzehnteln, r = Pause, | nur zur Übersicht (wird geprüft)
function tune(text) {
  const out = new Map();
  text.split('|').forEach((bar, b) => {
    let at = 0;
    for (const word of bar.trim().split(/\s+/)) {
      const [name, length] = word.split(':');
      if (name !== 'r') out.set(b * 16 + at, [midi(name), Number(length)]);
      at += Number(length);
    }
    if (at !== 16) throw new Error(`Takt ${b + 1} hat ${at} statt 16 Sechzehntel: ${bar}`);
  });
  return out;
}

// ---------- Die Stücke ----------
// form: Abschnitt und Transposition. Rhythmen: 16 Zeichen je Takt, x laut, o leise, . Pause.
// Bass: R Grundton, 8 Oktave, 3 5 7 Akkordton, a Leitton zum nächsten Takt, - Ende.
// rush: kommt dazu, sobald mehrere Pannen laufen. riff: Akkordschläge, X lang gehalten.
const FUNK = { kick: 'x..o..x...xo....|x..o..x..x....o.', snare: '....x..o.o..x..o', hat: 'x.xox.x.x.xox...', open: '..............x.' };
const SWING = { ride: 'x...x.x.x...x.x.', brush: 'o...x...o...x..o', kick: 'o.......o.......' };
const POLKA = { kick: 'x.......x.......', brush: '....x.......x.o.', block: '..............o.|........x.x.....' };
const CHASE = { kick: 'x..x..x.x..x..x.|x..x..x.x.x...xo', snare: '....x..o....x.oo', hat: 'x.o.x.o.x.o.x.o.', tamb: '..x...x...x...x.' };
const BOSSA = { rim: 'x.....x.....x...|....x.....x.....', kick: 'x.....ox......ox', shaker: 'x.oox.oox.oox.oo' };
const FILL = { snare: 'x..ox.o.....xxxx', tom: '........xx......', floor: '..........xx....', kick: 'x...x...x...x...' };
const SOFT_FILL = { brush: 'o...x...o.o.xoxo', kick: 'o.......o.......', ride: 'x...x.x.x.......' };

export const SONGS = [
  { // Begrüßung: Showband-Funk
    name: 'Guten Abend, Bruchbude', bpm: 118, swing: 'sixteen', form: [['A', 0], ['B', 0], ['A', 0], ['B', 0]],
    A: {
      chords: 'C6 | Am7 | Dm7 | G9 | Em7 | A7 | Dm7 | G9', drums: FUNK, fill: FILL,
      bass: ['bass', 36, 'R..R..8.R.5.7.8a|R..R..8..R.5.a.a'],
      riffs: [['guitar', 60, '..x.o.x...xo..x.'], ['rhodes', 55, 'X.....x...x.....']],
      tunes: [['brass', 0.95, `G4:2 E5:2 D5:3 C5:5 r:4 | r:4 A4:2 C5:2 E5:2 D5:2 C5:4 | A4:2 F5:2 E5:3 D5:5 r:4 | r:4 B4:2 D5:2 F5:2 E5:2 D5:4
        | B4:2 G5:2 F5:3 E5:5 r:4 | r:4 C#5:2 E5:2 G5:2 F5:2 E5:4 | F5:2 F5:2 r:2 E5:2 D5:4 A4:4 | B4:4 C5:2 B4:2 G4:2 r:6`]],
      rush: { drums: { conga: 'x..xo.x...x.x.o.', tumba: '..x.....x....x.x', bell: 'x...x...x...x...' }, riffs: [['clav', 60, 'x..xo.x.x.ox..xo']] },
    },
    B: {
      chords: 'Fmaj7 | F#dim7 | C6 | A7 | Dm7 | G9 | C6 | G7', drums: { ...FUNK, bell: 'x...x...x...x...' }, fill: FILL,
      bass: ['bass', 36, 'R.....R.5...R.a.|R.....R.8.R.5.a.'],
      riffs: [['guitar', 60, 'o.x.o.xoo.x.o.xo'], ['organ', 55, 'X...............']],
      tunes: [['vibes', 1.1, `A5:6 G5:2 F5:4 E5:4 | D#5:6 C5:2 A4:4 C5:4 | E5:6 D5:2 C5:4 G4:4 | C#5:8 E5:8 | D5:2 F5:2 A5:6 G5:2 F5:4 | F5:2 E5:2 D5:6 B4:6 | C5:12 r:4 | r:16`],
        ['brass', 0.7, `r:16 | r:10 C5:2 r:2 D#5:2 | r:16 | r:8 G5:2 r:2 A5:4 | r:16 | r:8 F5:2 r:2 G5:4 | r:4 G4:2 E5:2 D5:3 C5:5 | B4:2 r:4 B4:2 D5:2 r:2 F5:4`]],
      rush: { drums: { conga: 'x..xo.x...x.x.o.', tumba: '..x.....x....x.x' }, riffs: [['clav', 60, 'x..xo.x.x.ox..xo']] },
    },
  },
  { // Kochen: tapsiger Ragtime
    name: 'Das brennt nur ein bisschen', bpm: 132, swing: 'eight', form: [['A', 0], ['A', 0], ['B', 0], ['A', 0], ['C', 0]],
    A: {
      chords: 'G6 | E7 | A7 | D7 | G6 | E7 | A7,D7 | G6', drums: POLKA, fill: SOFT_FILL,
      bass: ['tuba', 31, 'R...-...5...-...|R...-...5...-.a.'],
      riffs: [['pizz', 60, '....x.......x...'], ['nylon', 55, '....x.......x.o.']],
      tunes: [['clarinet', 1, `D5:2 B5:2 A5:2 G5:4 r:2 E5:2 D5:2 | G#5:2 E5:2 r:2 D5:2 B4:4 r:4 | E5:2 C#6:2 B5:2 A5:4 r:2 F#5:2 E5:2 | A5:2 F#5:2 r:2 D#5:2 D5:4 r:4
        | D5:2 B5:2 A5:2 G5:4 r:2 E5:2 D5:2 | G#5:2 B5:2 D6:4 C6:2 B5:2 G#5:4 | A5:2 G5:2 E5:2 C#5:2 D5:2 E5:2 F#5:2 A5:2 | G5:4 r:4 G4:2 r:6`]],
      rush: { drums: { block: 'x.x.x.x.x.x.x.x.', snare: 'o.ooo.ooo.ooo.oo' }, riffs: [['marimba', 67, 'x.x.x.x.x.x.x.x.']] },
    },
    B: {
      chords: 'C6 | C#dim7 | G6 | E7 | Am7 | D7 | G6 | D7', drums: { ...POLKA, shaker: 'x.o.x.o.x.o.x.o.' }, fill: SOFT_FILL,
      bass: ['upright', 31, 'R...5...8...5.a.'],
      riffs: [['nylon', 55, '....x.......x...']],
      tunes: [['marimba', 1.2, `E5:2 G5:2 E5:2 C5:2 E5:4 G5:4 | E5:2 G5:2 E5:2 C#5:2 A#4:4 C#5:4 | D5:2 G5:2 D5:2 B4:2 D5:4 B5:4 | G#5:2 B5:2 G#5:2 E5:2 D5:4 r:4
        | C5:2 E5:2 A5:2 C6:2 B5:2 A5:2 G5:2 E5:2 | F#5:2 A5:2 C6:2 A5:2 F#5:4 D5:4 | G5:2 r:2 B4:2 C5:2 C#5:2 D5:2 r:4 | r:4 D5:2 r:2 D5:2 r:6`],
      ['clarinet', 0.55, `r:8 G4:8 | r:8 G4:8 | r:8 D5:4 G5:4 | r:12 E5:2 D5:2 | r:8 E5:8 | r:8 C5:8 | r:4 B4:4 r:8 | r:16`]],
      rush: { drums: { block: 'x.x.x.x.x.x.x.x.', snare: 'o.ooo.ooo.ooo.oo' }, riffs: [['pizz', 67, 'x.x.x.x.x.x.x.x.']] },
    },
    C: { // Der Topf kocht über
      chords: 'Em | Em | B7 | B7 | Em | C7 | B7 | D7', drums: { kick: 'x.......x.......', tom: '....o.......o...', block: '..x...x...x...x.' }, fill: FILL,
      bass: ['pizz', 40, 'R...5...R...5...'],
      riffs: [['pizz', 64, '..x...x...x...x.']],
      tunes: [['tuba', 1, `E3:2 r:2 G3:2 F#3:2 E3:4 B2:4 | E3:2 F#3:2 G3:2 A3:2 B3:4 r:4 | D#3:2 r:2 F#3:2 E3:2 D#3:4 B2:4 | B2:2 C#3:2 D#3:2 F#3:2 A3:4 r:4
        | G3:4 F#3:2 E3:2 B3:4 r:4 | A#3:4 G3:2 E3:2 C3:4 r:4 | B3:2 A3:2 F#3:2 D#3:2 B2:4 r:4 | r:4 D4:2 C4:2 A3:2 F#3:2 D3:4`],
      ['clarinet', 0.6, `r:12 E5:1 F5:1 E5:2 | r:12 G5:4 | r:12 D#5:1 E5:1 D#5:2 | r:12 A5:4 | r:12 G5:1 A5:1 G5:2 | r:12 E5:4 | r:12 D#5:4 | D5:4 r:12`]],
      rush: { drums: { snare: 'o.ooo.ooo.ooo.oo' }, riffs: [['marimba', 64, 'x.x.x.x.x.x.x.x.']] },
    },
  },
  { // Studiogast: Ledersessel-Jazz
    name: 'Nehmen Sie doch Platz', bpm: 96, swing: 'eight', form: [['A', 0], ['B', 0], ['A', 0]],
    A: {
      chords: 'Fmaj7 | D7b9 | Gm7 | C9 | Am7 | D7b9 | Gm7,C9 | F6', drums: SWING, fill: SOFT_FILL,
      bass: ['upright', 33, 'R...3...5...a...|R...5...3...a...'],
      riffs: [['rhodes', 55, 'X.....x.......o.|..X.......x.....']],
      tunes: [['vibes', 1, `C5:2 A5:4 G5:2 F5:6 r:2 | r:4 F#5:2 A5:2 C6:4 A5:4 | D5:2 A#5:4 A5:2 G5:6 r:2 | r:4 E5:2 G5:2 A#5:4 G5:4
        | E5:2 C6:4 A5:2 G5:6 r:2 | r:4 F#5:2 G5:2 A5:4 D#5:4 | D5:4 F5:2 G5:2 E5:4 D5:4 | C5:8 r:8`]],
      rush: { drums: { shaker: 'x.o.x.o.x.o.x.o.', conga: '......x.....x.x.' }, riffs: [['pizz', 60, 'x...x...x...x...']] },
    },
    B: {
      chords: 'Bbmaj7 | Bbm6 | Am7 | D7 | Gm7 | Gm7 | C9 | C9', drums: { ...SWING, rim: '............x...' }, fill: SOFT_FILL,
      bass: ['upright', 33, 'R.......5...a...'],
      riffs: [['rhodes', 55, 'X...............|X.......x.......'], ['nylon', 60, '..o...o...o...o.']],
      tunes: [['mute', 1, `D5:8 F5:4 A5:4 | G5:6 F5:2 C#5:8 | C5:8 E5:4 G5:4 | F#5:6 E5:2 C5:8 | A#4:4 D5:4 F5:6 D5:2 | G5:8 F5:4 D5:4 | E5:4 G5:4 A#5:4 A5:4 | G5:8 r:8`]],
      rush: { drums: { shaker: 'x.o.x.o.x.o.x.o.', conga: '......x.....x.x.' }, riffs: [['pizz', 60, 'x...x...x...x...']] },
    },
  },
  { // Finale: Verfolgungsjagd mit Happy End
    name: 'Drei Minuten Restwürde', bpm: 140, form: [['A', 0], ['B', 0], ['A', 2], ['B', 2]],
    A: {
      chords: 'Am7 | Am7 | F9 | E7b9 | Am7 | Am7 | F6,G6 | Am7', drums: CHASE, fill: FILL,
      bass: ['bass', 33, 'R.RR8.R.R.RR7.5a|R.RR8.R.R.R.5.a.'],
      riffs: [['guitar', 60, 'x.oxo.x.x.oxo.x.'], ['organ', 57, '......x...x.....']],
      tunes: [['brass', 1, `E4:2 C5:2 B4:3 A4:5 r:4 | r:2 A4:2 C5:2 E5:2 D5:4 C5:4 | C5:2 A5:2 G5:3 F5:5 r:4 | r:2 E5:2 G#5:2 B5:2 G#5:4 E5:4
        | E5:2 C6:2 B5:3 A5:5 r:4 | r:2 A5:2 G5:2 E5:2 D5:4 C5:4 | A4:2 C5:2 F5:4 D5:2 G5:2 B5:4 | A5:4 r:4 E5:2 A5:2 r:4`]],
      rush: { drums: { bell: 'x.x.x.x.x.x.x.x.', conga: 'x.oxo.xox.oxo.xo' }, riffs: [['clav', 60, 'xoxxoxxoxoxxoxxo']] },
    },
    B: {
      chords: 'C6 | G6 | Am7 | Fmaj7 | C6 | G6 | F6,G6 | E7', drums: { ...CHASE, clap: '....x.......x...', open: '..x...x...x...x.' }, fill: FILL,
      bass: ['bass', 33, 'R..R..R.5..5..a.|R..R..8.R..5..a.'],
      riffs: [['organ', 57, 'X...............'], ['guitar', 60, '..x...x...x...x.']],
      tunes: [['brass', 1, `G4:2 E5:2 D5:3 C5:5 E5:4 | D5:6 B4:2 G4:4 D5:4 | A4:2 E5:2 D5:3 C5:5 E5:4 | F5:6 C5:2 A4:4 C5:4 | G4:2 E5:2 D5:3 C5:5 G5:4 | B5:6 A5:2 G5:4 D5:4 | A5:4 F5:4 G5:4 B5:4 | G#5:8 B5:4 r:4`],
        ['vibes', 0.7, `G5:2 E6:2 D6:3 C6:9 | r:16 | A5:2 E6:2 D6:3 C6:9 | r:16 | G5:2 E6:2 D6:3 C6:9 | r:16 | A5:8 B5:8 | G#5:16`]],
      rush: { drums: { bell: 'x.x.x.x.x.x.x.x.', conga: 'x.oxo.xox.oxo.xo' }, riffs: [['clav', 60, 'xoxxoxxoxoxxoxxo']] },
    },
  },
  { // Lobby und Zeitungskritik: Warteschleife
    name: 'Bitte bleiben Sie dran', bpm: 108, level: 0.75, form: [['A', 0], ['A', 0], ['B', 0], ['A', 0]],
    A: {
      chords: 'Dmaj7 | Dmaj7 | Em7 | A9 | Em7 | A9 | Dmaj7 | B7b9', drums: BOSSA,
      bass: ['upright', 33, 'R.....5.5.....R.|R.....5.5.....a.'],
      riffs: [['nylon', 57, 'x..x..x...x..x..|..x...x..x..x...']],
      tunes: [['flute', 1, `A4:3 F#5:3 E5:4 D5:6 | r:4 F#5:3 A5:3 C#6:6 | B5:6 G5:4 E5:6 | r:4 C#5:3 E5:3 G5:6 | B4:3 G5:3 F#5:4 E5:6 | r:4 E5:3 G5:3 B5:6 | A5:6 F#5:4 D5:6 | r:4 D#5:4 F#5:4 A5:4`]],
    },
    B: {
      chords: 'Gmaj7 | Gm6 | F#m7 | B7b9 | Em7 | A9 | D6 | A9', drums: { ...BOSSA, block: '..........x..x..|................' },
      bass: ['upright', 33, 'R.....5.5.....R.|R.....5.5.....a.'],
      riffs: [['nylon', 57, 'x..x..x...x..x..|..x...x..x..x...'], ['rhodes', 57, 'X...............']],
      tunes: [['vibes', 1, `B5:10 A5:6 | A#5:10 G5:6 | A5:6 F#5:4 E5:6 | D#5:6 F#5:4 A5:6 | G5:6 B5:4 D6:6 | C#6:6 B5:4 G5:6 | F#5:10 r:6 | r:16`],
        ['flute', 0.6, `r:16 | r:16 | r:10 C#5:6 | r:16 | r:16 | r:16 | r:4 A4:3 F#5:3 E5:6 | C#5:10 r:6`]],
    },
  },
  { // Einspieler: Werbeblock von 1985. Bei 120 Schlägen dauert der Film genau sechs Takte, der letzte endet mit dem Firmenlogo „Sen-de-pau-se“.
    // Takt 7 und 8 laufen nur, wenn die Regie zu spät zurückschaltet. Die Sprechpausen am Ende von Takt 2, 4 und 6 füllen Glas und Fanfare.
    name: 'Jetzt neu im Handel', bpm: 120, level: 0.85, form: [['A', 0]],
    A: {
      chords: 'Ebadd9 | Cm7 | Abmaj7 | Bbsus9,Bb | Abmaj7,Bb | Ebadd9 | Cm7 | Bbsus9,Bb',
      drums: { kick: 'x.....x.x.......|x.....x.x.....o.', gated: '....x.......x...', clap: '....o.......o...', hat: 'x.o.o.o.x.o.o.o.', open: '................|..............o.|................|..............o.|................|................|................|................', tom: '................|................|................|.............x..|................|.........x......|................|................', floor: '................|................|................|..............x.|................|..........x.....|................|................' },
      fill: { kick: 'x.....x.x.......', gated: '....x...........', tom: '........x.xx....', floor: '............x.x.', hat: 'x.o.x.o.........' },
      bass: ['synthbass', 33, 'R.8.R.8.R.8.R.8.|R.8.R.8.R.8.5.a.'],
      riffs: [['strings', 56, 'X...............|X...............|X...............|X.......X.......|X.......X.......|X...............|X...............|X.......X.......'], ['epiano', 60, 'X.....x...x.....'],
        ['fanfare', 63, 'x...............|................|................|............x.x.|................|x...............|................|............x.x.']],
      tunes: [['synth', 0.9, `Bb4:2 G5:4 F5:2 Eb5:4 F5:2 G5:2 | Bb5:6 G5:6 r:4 | C5:2 G5:4 F5:2 Eb5:4 F5:2 G5:2 | F5:8 D5:4 r:4
        | Eb5:2 C6:4 Bb5:2 F5:4 G5:2 F5:2 | Eb5:7 r:9 | r:2 G5:4 F5:2 Eb5:4 F5:2 G5:2 | F5:6 G5:2 Ab5:3 r:5`],
      ['glass', 0.8, `r:16 | r:10 G5:2 Bb5:2 Eb6:2 | r:16 | r:12 F5:2 Bb5:2 | r:16 | r:8 Bb5:2 G6:2 F6:2 Eb6:2 | r:16 | r:16`]],
    },
  },
];
export const LOBBY = 4;
export const CLIP = 5;
for (const song of SONGS) for (const [name] of song.form) {
  const s = song[name];
  if (s.ready) continue;
  s.ready = true;
  s.chords = chords(s.chords);
  s.tunes = s.tunes.map(([inst, power, text]) => [inst, power, tune(text)]);
}

// ---------- Spielen ----------
const LATE = { sixteen: [0, 0.18, 0, 0.18], eight: [0, 0.33, 0.62, 0.33] }; // Verspätung in Sechzehnteln
const at = (pattern, bar, i) => { const bars = pattern.split('|'); return bars[bar % bars.length][i]; };
const heldUntil = (pattern, bar, i) => { let n = 1; while (i + n < 16 && at(pattern, bar, i + n) === '.') n++; return n; };
export const barsOf = (song) => song.form.length * 8;

// Alle Töne eines Sechzehntels: play(Instrument, Ton, Startversatz, Länge, Anschlag, nur bei Pannen)
export function eachNote(song, index, play) {
  const bar = Math.floor(index / 16) % barsOf(song), i = index % 16, b = bar % 8, [name, shift] = song.form[Math.floor(bar / 8)], part = song[name];
  const sixteenth = 15 / song.bpm, late = (song.swing ? LATE[song.swing][i % 4] : 0) * sixteenth, now = part.chords[b][i < 8 ? 0 : 1];
  const drums = (set, rush) => { for (const [d, p] of Object.entries(set)) { const x = at(p, b, i); if (x !== '.') play(d, 0, late, 0, x === 'x' ? 1 : 0.45, rush); } };
  const riffs = (list, rush) => {
    for (const [inst, from, p] of list) {
      const x = at(p, b, i);
      if (x === '.') continue;
      const time = (x === 'X' ? heldUntil(p, b, i) * 0.96 : 1.1) * sixteenth;
      voicing(now, from + shift).forEach((n, k) => play(inst, n + 0, late + k * (inst === 'guitar' || inst === 'nylon' ? 0.007 : 0.002), time, x === 'o' ? 0.5 : 0.9, rush));
    }
  };
  const last = b === 7 && part.fill;
  drums(last ? part.fill : part.drums, false);
  if (b === 0 && i === 0) play('crash', 0, 0, 0, song.bpm > 110 ? 0.8 : 0.25, false);
  riffs(part.riffs, false);
  if (part.rush) { if (!last) drums(part.rush.drums, true); riffs(part.rush.riffs, true); }

  const [inst, floor, walk] = part.bass, step = at(walk, b, i);
  if (step !== '.' && step !== '-') {
    const next = i < 8 && part.chords[b][1] !== now ? part.chords[b][1] : part.chords[(b + 1) % 8][0];
    const low = (pc) => floor + (((pc - floor) % 12) + 12) % 12, root = low(now.root), third = now.notes.includes(3) ? 3 : 4;
    const n = { R: root, 8: root + 12, 3: root + third, 5: root + (now.notes.includes(6) ? 6 : 7), 7: root + (now.notes.includes(11) ? 11 : now.notes.includes(9) ? 9 : 10), a: low(next.root) - 1 }[step];
    play(inst, n + shift, late, heldUntil(walk, b, i) * sixteenth * 0.9, i % 8 ? 0.85 : 1, false);
  }
  for (const [lead, power, notes] of part.tunes) {
    const x = notes.get(b * 16 + i);
    if (!x) continue;
    const time = x[1] * sixteenth * 0.92;
    play(lead, x[0] + shift, late, time, power, false);
    // Bläsersatz: zwei Stimmen unter der Melodie
    if (lead === 'brass') voicing(now, x[0] - 12).map((n) => n + 0).filter((n) => n < x[0] - 2).sort((p, q) => q - p).slice(0, 2).forEach((n) => play('brass', n + shift, late + 0.004, time, power * 0.5, false));
  }
}

// Mischpult der Band. room = Nachhall
export function createBand(c, out, room) {
  const calm = c.createGain(), rush = c.createGain(), glue = c.createDynamicsCompressor(), tape = c.createWaveShaper(), low = c.createBiquadFilter();
  tape.curve = Float32Array.from({ length: 1025 }, (_, i) => { const x = i / 512 - 1; return Math.tanh(x * 1.5) / Math.tanh(1.5); });
  glue.threshold.value = -16;
  glue.ratio.value = 2.5;
  glue.attack.value = 0.012;
  glue.release.value = 0.16;
  low.type = 'highpass';
  low.frequency.value = 34;
  calm.gain.value = 0.42;
  rush.gain.value = 0;
  for (const g of [calm, rush]) g.connect(low);
  low.connect(tape).connect(glue).connect(out);
  const strips = {};
  const strip = (name, inRush) => strips[name + inRush] ??= (() => {
    const i = INSTRUMENTS[name] ?? DRUMS[name], g = c.createGain(), p = c.createStereoPanner(), bus = inRush ? rush : calm;
    p.pan.value = i.pan ?? 0;
    g.connect(p).connect(bus);
    if (i.send) { const s = c.createGain(); s.gain.value = i.send; p.connect(s).connect(room); if (inRush) { const r = c.createGain(); s.disconnect(); s.connect(r).connect(room); r.gain.value = 0; rushSends.push(r); } }
    if (i.sway) { const l = c.createOscillator(), depth = c.createGain(); l.frequency.value = i.sway; depth.gain.value = 0.22; l.connect(depth).connect(p.pan); l.start(); }
    return g;
  })();
  const rushSends = [];
  return {
    out,
    step(song, index, t) {
      eachNote(song, index, (name, n, late, time, power, inRush) => {
        if (inRush && rush.gain.value < 0.01) return;
        note(c, strip(name, inRush), name, n, Math.max(0, t + late + (chance() - 0.5) * 0.006), time, power * (0.93 + chance() * 0.14));
      });
    },
    rush(x) { for (const g of [rush, ...rushSends]) g.gain.setTargetAtTime(x * 0.42, c.currentTime, 0.5); },
  };
}

// Rechnet alle Töne vorab in kleinen Häppchen, damit später nichts ruckelt
export function prepare(c) {
  const wanted = new Map();
  const want = (name, n) => { const base = INSTRUMENTS[name] ? nearest(n) : n; wanted.set(`${name}${base}`, [name, base]); };
  for (const name of ['kick', 'crash']) want(name, 0);
  for (const song of [SONGS[LOBBY], ...SONGS.slice(0, LOBBY), ...SONGS.slice(LOBBY + 1)]) for (let i = 0; i < barsOf(song) * 16; i++) eachNote(song, i, want);
  for (const [name, d] of Object.entries(DRUMS)) for (let k = 1; k < (d.takes ?? 1); k++) want(name, k);
  const all = [...wanted.values()];
  const next = () => { const job = all.shift(); if (!job) return; sample(c, ...job); setTimeout(next, 12); };
  next();
  return all.length;
}

// ---------- Kurze Einspieler mit dem Thema ----------
const hit = (c, out, t, notes, time, power = 0.7) => notes.forEach((n) => note(c, out, 'brass', n, t, time, power));
const quieter = (c, out) => { const g = c.createGain(); g.gain.value = 0.62; g.connect(out); return g; };
export const STINGS = {
  jingle(c, out, t) {
    out = quieter(c, out);
    const s = 15 / 118;
    [[0, 67, 1.7], [2, 76, 1.7], [4, 74, 2.6], [7, 72, 5]].forEach(([d, n, len]) => { hit(c, out, t + d * s, [n, n - 5, n - 9], len * s, 0.42); note(c, out, 'vibes', n + 12, t + d * s, len * s, 0.5); });
    [[0, 'kick'], [4, 'kick'], [7, 'kick'], [7, 'crash'], [2, 'snare'], [11, 'tom'], [12, 'tom'], [13, 'floor'], [14, 'snare'], [15, 'snare']].forEach(([d, n]) => note(c, out, n, 0, t + d * s, 0, 0.8));
    [[0, 48], [4, 43], [7, 36]].forEach(([d, n]) => note(c, out, 'bass', n, t + d * s, 3 * s, 1));
  },
  finale(c, out, t) {
    out = quieter(c, out);
    const s = 0.125;
    [[0, 67], [2, 76], [4, 74], [7, 72], [10, 76], [12, 79]].forEach(([d, n]) => hit(c, out, t + d * s, [n, n - 5, n - 9], 1.7 * s, 0.42));
    hit(c, out, t + 16 * s, [84, 79, 76, 72, 67], 2, 0.3);
    [[0, 48], [4, 43], [7, 45], [10, 41], [12, 43], [16, 36]].forEach(([d, n]) => note(c, out, 'bass', n, t + d * s, 0.3 + (d === 16 ? 1.4 : 0), 0.9));
    [0, 4, 7, 10, 12, 16].forEach((d) => note(c, out, 'kick', 0, t + d * s, 0, 0.8));
    [13, 13.5, 14, 14.5, 15, 15.5].forEach((d, i) => note(c, out, 'snare', 0, t + d * s, 0, 0.35 + i * 0.1));
    note(c, out, 'crash', 0, t + 16 * s, 0, 1);
    [72, 76, 79, 84, 88].forEach((n, i) => note(c, out, 'vibes', n, t + 17 * s + i * 0.06, 1.5, 0.6));
    hit(c, out, t + 16 * s + 2.2, [84, 79, 76, 72], 0.14, 0.4);
    note(c, out, 'kick', 0, t + 16 * s + 2.2, 0, 0.9);
    note(c, out, 'bass', 36, t + 16 * s + 2.2, 0.2, 1);
  },
};
