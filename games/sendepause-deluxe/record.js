// Protokoll der Sendung: was offen war, wie es ausging, wer half, wie die Luft und die Quote standen. Reine Regeln, kein DOM.
import { tasks } from './overtime.js';
import { segmentAt } from './rundown.js';
import { heldBy } from './change.js';
import { inShot } from './spot.js';

const SAMPLE = 2000, LATE = 5000; // Quote alle zwei Sekunden, überzogen ab fünf Sekunden
const fresh = (name) => ({ name, pushed: 0, onAir: 0, laughs: 0, cuts: [] });

export function createRecord() {
  const closed = [], open = new Map(), mishaps = [], byMishap = new Map(), breaks = [], samples = [], moments = [], people = {};
  const air = { clean: 0, total: 0 };
  let late = 0, brk = null, next = SAMPLE, now = 0, count = null, subs = new Set(), missed = false, credits = [], slips = {};

  const mishapOf = (m) => {
    if (!byMishap.has(m.id)) {
      const e = { type: m.type, from: now, dur: m.total, late: 0, outcome: 'open', by: [] };
      byMishap.set(m.id, e); mishaps.push(e);
    }
    return byMishap.get(m.id);
  };

  return {
    watch(s, dt, measured) {
      now = s.t;
      const all = tasks(s), list = all.filter((t) => typeof t.key === 'string'); // Pannen kommen über s.mishaps
      const seg = segmentAt(s.rundown, s.t);
      count ??= s.players.length;
      for (const p of s.players) people[p.id] ??= fresh(p.name);
      // Neue Aufgaben öffnen, offene nachführen
      for (const t of list) {
        const id = t.key + '|' + t.name;
        if (!open.has(id)) open.set(id, { key: t.key, e: { area: t.key, segment: seg.id, name: t.name, from: s.t, dur: t.total, late: 0, slips: 0, outcome: 'open', by: [] } });
        const e = open.get(id).e; e.late = Math.max(e.late, -t.left);
      }
      // Ein Fehler ohne offene Aufgabe steht nur als Eintrag für die Fehlerzahl des Abschnitts
      for (const area in slips) { // je Bereich der offene Auftritt, sonst der letzte geschlossene des Abschnitts, sonst ein Eintrag für die Fehlerzahl
        const cur = [...open.values()].find((o) => o.e.area === area), last = [...closed].reverse().find((e) => e.area === area && e.segment === seg.id);
        if (cur) cur.e.slips += slips[area];
        else if (last) last.slips += slips[area];
        else closed.push({ area, segment: seg.id, name: seg.name, from: s.t, dur: 0, late: 0, slips: slips[area], outcome: 'open', by: [] });
      }
      slips = {};
      for (const [id, { key, e }] of open) {
        if (list.some((t) => t.key + '|' + t.name === id)) continue;
        e.outcome = subs.has(key) ? 'sub' : missed ? 'missed' : count > s.players.length ? 'gone' : 'solved';
        if (e.outcome === 'solved') e.by = [...credits];
        closed.push(e); open.delete(id);
      }
      // Pannen: offen, solange sie auf dem Schirm sind
      for (const m of s.mishaps) {
        if (m.phase !== 'on') continue;
        const e = mishapOf(m); e.late = Math.max(e.late, -m.left);
      }
      for (const [id, e] of byMishap) if (e.outcome === 'open' && subs.has(id) && !s.mishaps.some((m) => m.id === id)) e.outcome = 'sub';
      // Pausen
      if (s.ad && !brk) brk = { from: s.t };
      else if (!s.ad && brk) { breaks.push({ from: brk.from, to: s.t }); brk = null; }
      // Luft und Quote: Die Uhren stehen in Pause, Einfrieren und Einspieler still
      if (measured) {
        air.total += dt;
        if (!Object.values(s.trouble).some(Boolean)) air.clean += dt;
        if (all.some((t) => -t.left > LATE)) late += dt;
        for (const p of s.players) { // Möbelpacker und Rampensau
          if (heldBy(s, p.id)) people[p.id].pushed += dt;
          if (s.cams && inShot(s, p)) people[p.id].onAir += dt;
        }
      }
      while (s.t >= next) { samples.push(s.rating); next += SAMPLE; }
      count = s.players.length;
      subs = new Set(); missed = false; credits = [];
    },
    mishap(m, outcome, by = []) {
      const e = mishapOf(m);
      e.outcome = outcome === 'solved' && subs.has(m.id) ? 'sub' : outcome;
      e.by = [...by];
    },
    rescued(keys) { for (const k of keys) subs.add(k); },
    missed() { missed = true; },
    slip(area = 'stage') { slips[area] = (slips[area] ?? 0) + 1; },
    credit(id) { if (!credits.includes(id)) credits.push(id); },
    laugh(id) { (people[id] ??= fresh('')).laughs++; },
    cut(id, ms) { (people[id] ??= fresh('')).cuts.push(ms); },
    moment(t, label, review) { moments.push({ t, label, review }); },
    data(s) {
      const live = [...open.values()].map(({ e }) => ({ ...e, outcome: 'open', by: [...e.by] }));
      return {
        time: s.t,
        tasks: [...closed.map((e) => ({ ...e, by: [...e.by] })), ...live],
        mishaps: mishaps.map((e) => ({ ...e, by: [...e.by] })),
        air: { ...air }, late,
        breaks: brk ? [...breaks, { from: brk.from, to: s.t }] : breaks.map((b) => ({ ...b })),
        samples: [...samples],
        moments: moments.map((x) => ({ ...x })),
        people: { ...Object.fromEntries(Object.entries(people).map(([id, v]) => [id, { ...v, cuts: [...v.cuts] }])), ...Object.fromEntries(s.players.filter((p) => !people[p.id]).map((p) => [p.id, fresh(p.name)])) },
      };
    },
  };
}
