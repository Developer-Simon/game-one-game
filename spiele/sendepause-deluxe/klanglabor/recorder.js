// Mikrofon als unbearbeitete Messwerte, dazu Schneiden, Lautheit und WAV
const WORKLET = `registerProcessor('tap', class extends AudioWorkletProcessor { process([input]) { if (input[0]) this.port.postMessage({ frame: currentFrame, data: input[0].slice() }); return true; } });`;

export async function openMicrophone(c, onLevel) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
  const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
  await c.audioWorklet.addModule(url);
  URL.revokeObjectURL(url);
  const tap = new AudioWorkletNode(c, 'tap', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' });
  c.createMediaStreamSource(stream).connect(tap);
  let parts = null, extra = null;
  tap.port.onmessage = ({ data: { frame, data } }) => {
    let top = 0;
    for (const x of data) top = Math.max(top, Math.abs(x));
    onLevel(top);
    parts?.push(data);
    extra?.(frame, data);
  };
  return {
    onData(fn) { extra = fn; }, // laufend mithören, für die Loop-Maschine
    start() { parts = []; },
    stop() {
      const all = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
      let at = 0;
      for (const p of parts) { all.set(p, at); at += p.length; }
      parts = null;
      return all;
    },
  };
}

// Lautestes Zehntelsekunden-Fenster: so vergleichen wir Aufnahme und erzeugten Klang
export function loudness(d, rate) {
  const size = Math.max(1, Math.min(d.length, Math.round(rate * 0.1)));
  let sum = 0, best = 0;
  for (let i = 0; i < d.length; i++) {
    sum += d[i] * d[i];
    if (i >= size) sum -= d[i - size] * d[i - size];
    best = Math.max(best, sum);
  }
  return Math.sqrt(best / size);
}

// Stille vorn und hinten finden, etwas Luft lassen
export function findSound(d, rate) {
  const step = Math.round(rate * 0.01), levels = [];
  for (let i = 0; i < d.length; i += step) { let s = 0; for (let k = i; k < Math.min(d.length, i + step); k++) s += d[k] * d[k]; levels.push(Math.sqrt(s / step)); }
  const sorted = [...levels].sort((a, b) => a - b), floor = sorted[Math.floor(sorted.length * 0.1)] ?? 0, top = sorted.at(-1) ?? 0;
  const limit = Math.max(top * 0.06, Math.min(floor * 3, top * 0.4)), loud = (x) => x > limit;
  const first = levels.findIndex(loud), last = levels.findLastIndex(loud);
  if (first < 0) return [0, 1];
  return [Math.max(0, (first - 1) * step / d.length), Math.min(1, (last + 8) * step / d.length)];
}

// Ausschnitt mit weichen Rändern, tiefes Rumpeln entfernt, auf vollen Pegel gebracht
export function cut(d, rate, [from, to]) {
  const out = d.slice(Math.floor(from * d.length), Math.ceil(to * d.length)), k = 1 - Math.exp(-2 * Math.PI * 50 / rate);
  let low = out[0] ?? 0, top = 0;
  for (let i = 0; i < out.length; i++) { low += (out[i] - low) * k; out[i] -= low; }
  const fadeIn = rate * 0.003, fadeOut = rate * 0.03;
  for (let i = 0; i < out.length; i++) { out[i] *= Math.min(1, i / fadeIn, (out.length - i) / fadeOut); top = Math.max(top, Math.abs(out[i])); }
  if (top) for (let i = 0; i < out.length; i++) out[i] *= 0.9 / top;
  return out;
}

export function toWav(d, rate) {
  const v = new DataView(new ArrayBuffer(44 + d.length * 2)), text = (at, s) => [...s].forEach((ch, i) => v.setUint8(at + i, ch.charCodeAt(0)));
  text(0, 'RIFF'); v.setUint32(4, 36 + d.length * 2, true); text(8, 'WAVEfmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); text(36, 'data'); v.setUint32(40, d.length * 2, true);
  for (let i = 0; i < d.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i])) * 32767, true);
  return new Blob([v.buffer], { type: 'audio/wav' });
}
