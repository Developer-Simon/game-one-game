// Auswertung der Sendung: Protokoll in Noten, Kurve, Höhepunkte und Schlagzeile. Reine Regeln, kein DOM.
import { RUBRICS } from './rundown.js';
import { awards } from './awards.js';

const WEIGHTS = { segments: 35, mishaps: 25, air: 20, punctual: 20 };
const NAMES = { segments: 'Rubriken', mishaps: 'Pannen', air: 'Bild und Ton', punctual: 'Pünktlichkeit' };
const BANDS = [90, 75, 60, 45, 25]; // Untergrenze der Noten 1 bis 5
const CURVE_MAX = 120, MOMENTS = 5, SAMPLE = 2000, BEFORE = 4000, AFTER = 10_000;
const STAGE_AREAS = ['stage', 'change', 'standin'];

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

// value 0…1 → '1+' … '6'. Das Komma-Stellen-Runden verhindert, dass 0.9 als 89.99… in die 2 fällt.
export function grade(value) {
  const pct = Math.round(clamp(value) * 1e6) / 1e4;
  const i = BANDS.findIndex((b) => pct >= b);
  if (i < 0) return '6';
  const n = i + 1, low = BANDS[i], high = i === 0 ? 100 : BANDS[i - 1], third = (high - low) / 3;
  return pct >= high - third ? n + '+' : pct < low + third ? n + '-' : String(n);
}

// Wert eines Bereichs aus Schritten und Fehlern: gelöst minus ein Viertel der Fehler, je Schritt
const rubric = (tasks) => {
  const steps = tasks.filter((t) => t.dur > 0 && t.outcome !== 'gone');
  if (!steps.length) return null;
  const solved = steps.filter((t) => t.outcome === 'solved').length, slips = tasks.reduce((n, t) => n + t.slips, 0);
  return { value: clamp(Math.max(0, solved - 0.25 * slips) / steps.length), solved, count: steps.length };
};

export function review(data, { level, rating, master }) {
  const { time, samples } = data;
  const x = (t) => (time > 0 ? clamp(t / time) : 0);
  const areas = [], values = {};
  let segments = [];

  // Rubriken: alle Aufgaben der drei Bereiche. Die Einzelnoten nur aus der Bühne.
  const all = rubric(data.tasks.filter((t) => STAGE_AREAS.includes(t.area)));
  if (all) {
    const perSeg = new Map();
    for (const t of data.tasks.filter((t) => t.area === 'stage')) perSeg.set(t.segment, [...(perSeg.get(t.segment) ?? []), t]);
    const segs = [...perSeg].map(([id, list]) => ({ id, name: RUBRICS[id]?.name ?? id, r: rubric(list) })).filter((s) => s.r);
    segments = segs.map((s) => ({ name: s.name, grade: grade(s.r.value) }));
    const detail = segments.map((s) => `${s.name} ${s.grade}`).join(', ');
    values.segments = all.value;
    areas.push({ id: 'segments', name: NAMES.segments, grade: grade(all.value), detail });
  }

  // Pannen: wie viele gelöst sind
  const mishaps = data.mishaps;
  if (mishaps.length) {
    const solved = mishaps.filter((m) => m.outcome === 'solved').length;
    values.mishaps = solved / mishaps.length;
    areas.push({ id: 'mishaps', name: NAMES.mishaps, grade: grade(values.mishaps), detail: `${solved} von ${mishaps.length} gelöst` });
  }

  // Bild und Ton: Anteil der Sendezeit ohne Störung
  if (data.air.total > 0) {
    values.air = clamp(data.air.clean / data.air.total);
    areas.push({ id: 'air', name: NAMES.air, grade: grade(values.air), detail: `${Math.round(values.air * 100)} % sauber` });
  }

  // Pünktlichkeit: überzogene Zeit und Werbepausen kosten doppelt
  if (time > 0) {
    const brk = data.breaks.reduce((n, b) => n + b.to - b.from, 0);
    values.punctual = clamp(1 - 2 * (data.late + brk) / time);
    const pauses = data.breaks.length ? `, ${data.breaks.length} Werbepause${data.breaks.length === 1 ? '' : 'n'}` : '';
    areas.push({ id: 'punctual', name: NAMES.punctual, grade: grade(values.punctual), detail: `${Math.round(data.late / 1000)} s überzogen${pauses}` });
  }

  // Gesamtnote: fehlende Bereiche fallen weg, ihr Gewicht verteilt sich. Ohne jeden Bereich zählt die Quote.
  const active = areas.map((a) => a.id), weight = active.reduce((n, id) => n + WEIGHTS[id], 0);
  let value = weight ? active.reduce((n, id) => n + WEIGHTS[id] * values[id], 0) / weight : rating / 100;
  let g = grade(value);
  if (rating <= 0 && (parseInt(g) < 5 || g === '5+')) g = '5'; // Abgesetzt: höchstens eine 5

  const n = parseInt(g);
  const title = rating <= 0 ? 'SENDEPAUSE! Sendung mitten im Satz abgesetzt'
    : n <= 2 ? 'Fernsehwunder: Lokalsender sendet fehlerarm'
    : n <= 4 ? 'Es gab eine Sendung. Sie ging vorbei.'
    : 'Zuschauer schalten freiwillig Werbung ein';

  // Kurve: höchstens 120 Punkte, je Punkt der Mittelwert seines Abschnitts
  let curve = samples;
  if (samples.length > CURVE_MAX) {
    curve = Array.from({ length: CURVE_MAX }, (_, i) => {
      const part = samples.slice(Math.floor(i * samples.length / CURVE_MAX), Math.floor((i + 1) * samples.length / CURVE_MAX));
      return part.reduce((a, b) => a + b, 0) / part.length;
    });
  }

  // Höhepunkte: ein Satz je Moment, die größten Ausschläge nach dem Verlauf der Quote
  const at = (t) => (samples.length ? samples[clamp(Math.floor(t / SAMPLE) - 1, 0, samples.length - 1)] : 0);
  const firsts = data.moments.filter((m, i) => data.moments.findIndex((o) => o.review === m.review) === i);
  const picked = firsts.map((m) => ({ ...m, swing: at(m.t - BEFORE) - at(m.t + AFTER) }))
    .sort((a, b) => b.swing - a.swing).slice(0, MOMENTS).sort((a, b) => a.t - b.t);

  return {
    rating,
    average: samples.length ? Math.round(samples.reduce((a, b) => a + b, 0) / samples.length) : rating,
    level,
    title,
    grade: g,
    areas,
    segments,
    curve,
    breaks: data.breaks.map((b) => [x(b.from), x(b.to)]),
    moments: picked.map((m) => ({ x: x(m.t), label: m.label, review: m.review })),
    awards: awards(data),
    master,
  };
}
