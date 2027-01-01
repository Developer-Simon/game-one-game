// Macht die Stimme unkenntlich, auf zwei Arten:
// natural: setzt winzige Stücke der echten Stimme in anderer Tonlage und mit anderem Mundraum neu zusammen (PSOLA).
//          Atem und Lachen bleiben echt, dafür steckt noch mehr vom Original darin.
// strong:  baut die Stimme künstlich nach. Vom Original bleiben nur die Lautstärke in groben Frequenzbändern und die ungefähre
//          Betonung. Stimmklang, Tonlage und Feinheiten werden verworfen und durch eine künstliche Stimme ersetzt.
//          Einfaches Höher- oder Tieferdrehen würde nicht reichen, das kann man zurückrechnen.

// pitch = neue Tonlage in Hertz, mouth = Größe des Mundraums (über 1 kleiner), shake = Meckern pro Sekunde, rough = Heiserkeit
export const CHARACTERS = {
  host: { name: 'Moderator', pitch: 118, mouth: 0.88, rough: 0.12 },
  guest: { name: 'Gast', pitch: 235, mouth: 1.2, rough: 0.08 },
  fan: { name: 'Superfan', pitch: 430, mouth: 1.32, rough: 0.1 },
  goat: { name: 'Ziege', pitch: 370, mouth: 1.12, shake: 10, rough: 0.3 },
  duck: { name: 'Ente', pitch: 265, mouth: 1.4, shake: 55, rough: 0.3 },
  deep: { name: 'Brummbär', pitch: 68, mouth: 0.74, rough: 0.35 },
  crowd: { name: 'Gruppe', voices: 9, spread: 0.22 },
  murmur: { name: 'Gemurmel', voices: 6, spread: 1 },
};
const BANDS = 22, LOW = 110, HIGH = 7200;
const centers = Array.from({ length: BANDS }, (_, i) => LOW * (HIGH / LOW) ** (i / (BANDS - 1)));
const Q = 1 / ((HIGH / LOW) ** (0.5 / (BANDS - 1)) - (HIGH / LOW) ** (-0.5 / (BANDS - 1)));

// Bandpass, zweimal hintereinander für saubere Trennung
function band(d, rate, f, out = new Float32Array(d.length)) {
  const w = 2 * Math.PI * Math.min(f, rate * 0.45) / rate, a = Math.sin(w) / (2 * Q * 0.75), k = 1 / (1 + a), b0 = a * k, a1 = -2 * Math.cos(w) * k, a2 = (1 - a) * k;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0;
  for (let i = 0; i < d.length; i++) {
    const y = b0 * (d[i] - x2) - a1 * y1 - a2 * y2, z = b0 * (y - y2) - a1 * z1 - a2 * z2;
    x2 = x1; x1 = d[i]; y2 = y1; y1 = y; z2 = z1; z1 = z;
    out[i] = z;
  }
  return out;
}

// Alle 10 ms: Ist der Laut gesungen oder gehaucht, und geht die Betonung hoch oder runter?
function listen(d, rate) {
  const by = Math.max(1, Math.round(rate / 8000)), small = new Float32Array(Math.floor(d.length / by)), r = rate / by;
  for (let i = 0; i < small.length; i++) { let s = 0; for (let k = 0; k < by; k++) s += d[i * by + k]; small[i] = s / by; }
  const hop = Math.round(r * 0.01), size = Math.round(r * 0.032), min = Math.floor(r / 600), max = Math.ceil(r / 70), frames = [];
  for (let at = 0; at < small.length; at += hop) {
    const scores = [];
    let best = 0, lag = 0;
    if (at + size + max < small.length) for (let l = min; l <= max; l++) {
      let xy = 0, xx = 1e-9, yy = 1e-9;
      for (let i = at; i < at + size; i++) { const x = small[i], y = small[i + l]; xy += x * y; xx += x * x; yy += y * y; }
      best = Math.max(best, scores[l] = xy / Math.sqrt(xx * yy));
    } else if (frames.length) { frames.push(frames.at(-1)); continue; }
    // Der erste hohe Gipfel zählt, spätere sind Vielfache. Zwischen den Messpunkten wird geschätzt
    for (let l = min + 1; l < max && !lag; l++) {
      const [a, b, c] = [scores[l - 1], scores[l], scores[l + 1]];
      if (b > best * 0.88 && b >= a && b >= c) lag = l + (a - c) / (2 * (a - 2 * b + c) || 1);
    }
    frames.push(lag ? { voiced: Math.max(0, Math.min(1, (best - 0.45) / 0.3)), pitch: r / lag } : { voiced: 0, pitch: 0 });
  }
  const sung = frames.filter((f) => f.voiced > 0.5).map((f) => f.pitch).sort((a, b) => a - b), middle = sung[sung.length >> 1] || 1;
  let bend = 0, voiced = 0;
  return Object.assign(frames.map((f) => {
    // Betonung nur grob und halb so stark übernehmen, die echte Tonlage fällt weg
    const want = f.voiced > 0.5 ? Math.max(-7, Math.min(7, 12 * Math.log2(f.pitch / middle) * 0.5)) : bend;
    bend += (want - bend) * 0.25;
    voiced += (f.voiced - voiced) * 0.5;
    return { voiced, bend };
  }), { raw: frames, middle });
}

function analyse(d, rate) {
  const follow = 1 - Math.exp(-2 * Math.PI * 28 / rate);
  const levels = centers.map((f) => { const b = band(d, rate, f); let e = 0, e2 = 0; for (let i = 0; i < b.length; i++) { e += (Math.abs(b[i]) - e) * follow; e2 += (e - e2) * follow; b[i] = e2; } return b; });
  let top = 0;
  for (const l of levels) for (const x of l) top = Math.max(top, x);
  return { levels, floor: top * 0.012, frames: listen(d, rate), length: d.length };
}

function speak({ levels, floor, frames, length }, rate, { pitch, mouth, shake = 0, rough = 0.1 }) {
  const source = new Float32Array(length), out = new Float32Array(length), hop = rate * 0.01, tmp = new Float32Array(length);
  let phase = Math.random(), wobble = 0;
  for (let i = 0; i < length; i++) {
    const x = Math.min(frames.length - 1, i / hop), a = frames[Math.floor(x)], b = frames[Math.min(frames.length - 1, Math.floor(x) + 1)], m = x % 1;
    const voiced = a.voiced + (b.voiced - a.voiced) * m, bend = a.bend + (b.bend - a.bend) * m;
    wobble += (Math.random() * 2 - 1 - wobble) * 0.0015;
    const f = pitch * 2 ** ((bend + wobble * 6 + 0.25 * Math.sin(2 * Math.PI * 5.1 * i / rate)) / 12), step = f / rate;
    phase = (phase + step) % 1;
    // Sägezahn mit geglätteter Kante, sonst pfeift es
    let saw = 2 * phase - 1;
    if (phase < step) { const q = phase / step; saw -= q + q - q * q - 1; } else if (phase > 1 - step) { const q = (phase - 1) / step; saw -= q * q + q + q + 1; }
    const breath = (Math.random() * 2 - 1) * 0.9;
    source[i] = saw * voiced * (1 - rough * 0.5) + breath * Math.max(1 - voiced, rough * 0.5);
    if (shake) source[i] *= 0.6 + 0.4 * Math.sin(2 * Math.PI * shake * i / rate);
  }
  centers.forEach((f, k) => {
    band(source, rate, f * mouth, tmp);
    const lift = (f / 400) ** 0.45; // der Sägezahn ist oben leiser als eine Stimme
    for (let i = 0; i < length; i++) out[i] += tmp[i] * Math.max(0, levels[k][i] - floor) * lift;
  });
  return out;
}

// Echte Stimme in Stücken von zwei Schwingungen: Abstand der Stücke = Tonlage, ihre Dehnung = Mundraum
function reshape(d, rate, { pitch, mouth, shake = 0 }) {
  const { raw, middle } = listen(d, rate), hop = rate * 0.01, out = new Float32Array(d.length), breath = rate * 0.006;
  // Ausreißer glätten: mittlerer Wert aus fünf Nachbarn
  const periods = raw.map((_, i) => { const near = raw.slice(Math.max(0, i - 2), i + 3).filter((f) => f.voiced > 0.3).map((f) => f.pitch).sort((a, b) => a - b); return near.length > 2 ? rate / near[near.length >> 1] : 0; });
  const periodAt = (x) => periods[Math.min(periods.length - 1, Math.floor(x / hop))];
  // Liegt die Figur zu nah an der echten Tonlage, weicht sie mindestens vier Halbtöne aus
  const away = 12 * Math.log2(pitch / middle), shift = middle > 1 && Math.abs(away) < 4 ? (away < 0 ? -4 : 4) : away;
  const marks = [];
  for (let x = 0; x < d.length;) {
    const p = periodAt(x);
    let at = Math.round(x);
    if (p) for (let i = Math.max((marks.at(-1)?.[0] ?? -1) + 1, Math.round(x - p * 0.2)), top = -1; i < Math.min(d.length, x + p * 0.2); i++) if (d[i] > top) { top = d[i]; at = i; }
    marks.push([at, p]);
    x = Math.max(x + (p || breath) * 0.6, at + (p || breath));
  }
  for (let t = 0, m = 0; t < d.length;) {
    while (m + 1 < marks.length && Math.abs(marks[m + 1][0] - t) <= Math.abs(marks[m][0] - t)) m++;
    const [at, p] = marks[m], sway = shake && Math.sin(2 * Math.PI * shake * t / rate);
    const next = p ? p / 2 ** ((shift + sway) / 12) : breath * between(0.8, 1.2), half = (p || breath * 2) / mouth;
    const from = p ? at : at + between(-1, 1) * breath, loud = Math.min(1.4, Math.sqrt(next / half)) * (1 + sway * 0.4);
    for (let i = Math.ceil(Math.max(-half, -t)); i < half && t + i < out.length; i++) {
      const x = from + i * mouth, k = Math.floor(x);
      if (k >= 0 && k + 1 < d.length) out[Math.floor(t) + i] += (d[k] + (d[k + 1] - d[k]) * (x - k)) * (0.5 + 0.5 * Math.cos(Math.PI * i / half)) * loud;
    }
    t += Math.max(8, next);
  }
  return out;
}
// none:    unverändert
const voiceOf = (d, rate, style) => { if (style === 'none') return () => d.slice(); if (style === 'natural') return (c) => reshape(d, rate, c); const heard = analyse(d, rate); return (c) => speak(heard, rate, c); };

const between = (a, b) => a + Math.random() * (b - a);
// tune verschiebt die neue Stimme um Halbtöne
export function disguise(d, rate, character, tune = 0, style = 'natural') {
  if (style === 'none') return d.slice();
  const c = CHARACTERS[character], say = voiceOf(d, rate, style), up = 2 ** (tune / 12), mouthUp = 2 ** (tune / 30);
  if (!c.voices) return say({ ...c, pitch: c.pitch * up, mouth: c.mouth * mouthUp * between(0.97, 1.03) });
  const late = Math.round(rate * c.spread), out = new Float32Array(d.length + late);
  for (let v = 0; v < c.voices; v++) {
    const p = someone(v % 2), one = say({ ...p, pitch: p.pitch * up, mouth: p.mouth * mouthUp });
    const start = v ? Math.floor(Math.random() * late) : 0, speed = between(0.88, 1.13), loud = between(0.5, 1);
    for (let i = 0; i < out.length - start; i++) { const x = i * speed, k = Math.floor(x); if (k + 1 >= one.length) break; out[start + i] += (one[k] + (one[k + 1] - one[k]) * (x - k)) * loud; }
  }
  return out;
}

// Eine einzelne Person aus der Menge, abwechselnd hoch und tief
const someone = (high) => ({ pitch: high ? between(190, 300) : between(95, 160), mouth: high ? between(1.08, 1.28) : between(0.8, 0.98), rough: between(0.05, 0.3) });
export const asPerson = (d, rate, n, style = 'natural') => voiceOf(d, rate, style)(someone(n % 2));
export function hasVoice(d, rate) {
  const loud = [], hop = rate * 0.01, frames = listen(d, rate);
  frames.forEach((f, i) => { let s = 0; for (let k = Math.floor(i * hop); k < Math.min(d.length, (i + 1) * hop); k++) s += d[k] * d[k]; loud.push(s); });
  const top = Math.max(...loud), busy = frames.filter((_, i) => loud[i] > top * 0.02);
  return busy.filter((f) => f.voiced > 0.5).length > busy.length * 0.25;
}

// Aus dem Klatschen einer Person wird ein Saal. Nur für Geräusche ohne Stimme
export function applause(d, rate, people = 26, fade = true) {
  const out = new Float32Array(d.length);
  for (let p = 0; p < people; p++) {
    const speed = between(0.8, 1.25), start = Math.floor(Math.random() * d.length), loud = between(0.25, 1);
    for (let i = 0; i < d.length; i++) { const x = (start + i * speed) % (d.length - 1), k = Math.floor(x); out[i] += (d[k] + (d[k + 1] - d[k]) * (x - k)) * loud; }
  }
  if (fade) for (let i = 0; i < out.length; i++) out[i] *= Math.min(1, i / (rate * 0.15), (out.length - i) / (rate * 1.2));
  return out;
}
