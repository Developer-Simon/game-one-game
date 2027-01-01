// Sounds made in the browser: the building blocks and the figure sounds that every game with figures gets.
// A recording in voices/recordings/ replaces one of them, see audio.js.

export const rnd = (a, b) => a + Math.random() * (b - a);

const buffers = new WeakMap(); // each sound rendered once per AudioContext
export function buffer(c, name, seconds, fill, channels = 1) {
  if (!buffers.has(c)) buffers.set(c, {});
  const all = buffers.get(c);
  if (!all[name]) {
    all[name] = c.createBuffer(channels, Math.ceil(seconds * c.sampleRate), c.sampleRate);
    for (let i = 0; i < channels; i++) fill(all[name].getChannelData(i), c.sampleRate);
  }
  return all[name];
}

const hz = (n) => 440 * 2 ** ((n - 69) / 12);

// ---------- Building blocks: c = AudioContext, out = output, t = start time ----------
export function envelope(c, out, t, { gain, attack = 0.004, time, hold = 0 }) {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + attack);
  g.gain.setValueAtTime(gain, t + attack + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(time, attack + hold + 0.01));
  g.connect(out);
  return g;
}

export function tone(c, out, t, { from, to = from, time = 0.2, bend = time, type = 'sine', gain = 0.3, attack, hold, lowpass, lowpassTo, detune = 0 }) {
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

const white = (c) => buffer(c, 'white', 2, (d) => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });

export function noise(c, out, t, { time = 0.1, freq = 1500, to = freq, q = 1, gain = 0.4, attack = 0.002, hold, type = 'bandpass' }) {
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

export const bell = (c, o, t, f, gain = 0.16, time = 0.9) => [[1, 1], [2.01, 0.45], [2.76, 0.28], [5.4, 0.12]].forEach(([k, g]) => tone(c, o, t, { from: f * k, time: time / Math.sqrt(k), gain: gain * g }));
export const thump = (c, o, t, gain = 0.8, from = 130, to = 42, time = 0.18) => tone(c, o, t, { from, to, time, bend: time * 0.5, gain });

export const CHARACTER_SOUNDS = {
  pickup: (c, o, t) => { tone(c, o, t, { from: 380, to: 760, time: 0.12, type: 'triangle', gain: 0.25 }); noise(c, o, t, { time: 0.09, freq: 1200, gain: 0.35 }); },
  slap: (c, o, t) => { noise(c, o, t, { time: 0.045, freq: 2100, q: 0.9, gain: 1.4 }); noise(c, o, t, { time: 0.09, freq: 420, q: 1.2, gain: 0.9 }); },
  thud: (c, o, t) => { noise(c, o, t, { time: 0.16, freq: 140, to: 80, q: 1.6, gain: 1.6 }); noise(c, o, t, { time: 0.04, freq: 900, q: 0.8, gain: 0.5 }); },
  step: (c, o, t) => { thump(c, o, t, 0.4, rnd(95, 120), 55, 0.07); noise(c, o, t + 0.012, { time: 0.05, freq: rnd(1500, 2300), q: 0.8, gain: 0.13 }); },
  dance: (c, o, t) => { for (let i = 0; i < 8; i++) { thump(c, o, t + i * 0.42, 0.5, 125, 48, 0.16); noise(c, o, t + i * 0.42 + 0.21, { time: 0.05, freq: 7500, type: 'highpass', gain: 0.18 }); tone(c, o, t + i * 0.42 + 0.21, { from: hz([57, 60, 64, 62][i % 4]), time: 0.16, type: 'triangle', gain: 0.22 }); } },
  five: (c, o, t) => { noise(c, o, t, { time: 0.06, freq: 1300, q: 1, gain: 1.8 }); thump(c, o, t, 0.4, 220, 110, 0.07); [0, 4, 7].forEach((n, i) => bell(c, o, t + 0.05 + i * 0.05, hz(79 + n), 0.1, 0.7)); },
  land: (c, o, t) => { thump(c, o, t, 0.7, 110, 45, 0.12); noise(c, o, t + 0.01, { time: 0.09, freq: 700, q: 0.7, gain: 0.3 }); },
};
