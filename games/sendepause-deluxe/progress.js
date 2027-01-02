// Erfahrung, Freischalten und der gesicherte Stand. Reine Regeln, kein DOM: Der Speicher wird hereingereicht.
export const KEY = 'sendepause-deluxe-progress', MAX_FILE = 10 * 1024, MAX_LEVEL = 11;
const TYPE = 'sendepause-deluxe-progress', VERSION = 1, SALT = 'krawuttke', GRADES_KEPT = 5;

export const PER_RUBRIC = 50;
export const GRADE_FACTOR = { 1: 2, 2: 1.6, 3: 1.3, 4: 1, 5: 0.7, 6: 0.5 };
export const STUFE_FACTOR = { easy: 1, normal: 1.15, hard: 1.3 };
const STUFEN = ['easy', 'normal', 'hard'];

// Ab welchem Level etwas vorkommt. 'act:…' sind die Auftritte des Studiogasts, 'quiz' ist die Rubrik mit den Pulten
export const UNLOCKS = { // je Level höchstens eine Rubrik oder ein Auftritt. Der Studiogast ist erst nur Frau Krawuttke
  basics: 1, guest: 1, change: 1, camera: 1, curse: 1, goat: 1, fire: 1, applause: 1,
  cooking: 2, clip: 2,
  sneeze: 3, prop: 3, spot: 3,
  shopping: 4, parcel: 4,
  weather: 5, fan: 5,
  quiz: 6, blackout: 6,
  'act:quiz': 7, standin: 7,
  'act:tower': 8, boss: 8,
  'act:magic': 9,
  outside: 10,
  'act:juggle': 11,
};
export const NAMES = {
  basics: 'Grundlagen', cooking: 'Kochen', shopping: 'Teleshopping', change: 'Umbau', camera: 'Kameraausfall', curse: 'Flüche', goat: 'Ziege', fire: 'Feuer', applause: 'Schlussapplaus',
  clip: 'Einspieler', prop: 'Requisite', weather: 'Wetter', sneeze: 'Niesen', guest: 'Studiogast', 'act:quiz': 'Kreuzverhör', parcel: 'Paket', 'act:tower': 'Turm bauen', fan: 'Superfan',
  quiz: 'Quiz', blackout: 'Stromausfall', 'act:magic': 'Zaubertrick', boss: 'Senderchef', 'act:juggle': 'Jonglieren', spot: 'Versehentlich im Bild', outside: 'Außenreporter', standin: 'Moderator-Ausfall',
};
export const unlocked = (key, level) => (UNLOCKS[key] ?? 1) <= level;
export const unlockedBetween = (from, to) => Object.keys(UNLOCKS).filter((k) => UNLOCKS[k] > from && UNLOCKS[k] <= to);

// So viele Rubriken darf die Sendung eines Hosts auf diesem Level haben
export const maxRubrics = (level) => (level >= MAX_LEVEL ? 12 : level + 1);

// Was das Level nach n kostet: 1→2 kostet 50, 2→3 kostet 150, jedes weitere 25 mehr
export const cost = (level) => (level === 1 ? 50 : 150 + 25 * (level - 2));
// { level, into, need }: into Punkte von need bis zum nächsten Level
export function levelOf(points) {
  let level = 1, rest = Math.max(0, points);
  while (rest >= cost(level)) rest -= cost(level++);
  return { level, into: rest, need: cost(level) };
}
// Jede weitere Rubrik zählt weniger (Potenz 0,75): Zwölf bringen gut sechsmal so viel wie eine, nicht zwölfmal
export const earned = ({ rubrics, grade, level }) => Math.round(PER_RUBRIC * rubrics ** 0.75 * (GRADE_FACTOR[parseInt(grade, 10)] ?? 0) * (STUFE_FACTOR[level] ?? 1));
// Ohne eine 1 gibt eine Sendung höchstens diesen Anteil eines Level-Schritts: linear von 0,8 (ab 2 Rubriken) bis 2 (ab 12)
export const cap = (rubrics) => 0.8 + 1.2 * (Math.min(12, Math.max(2, rubrics)) - 2) / 10;

export const fresh = () => ({ version: VERSION, points: 0, seen: [], shows: 0, grades: [] });
const int = (x, max) => Number.isInteger(x) && x >= 0 && x <= max;
const known = (list) => (Array.isArray(list) ? Object.keys(UNLOCKS).filter((k) => list.includes(k)) : []);
const show = (g) => g && int(parseInt(g.grade, 10), 6) && parseInt(g.grade, 10) > 0 && String(g.grade).length <= 2 && STUFEN.includes(g.level);
// Nimmt nur, was stimmen kann. null: das ist kein Stand
export function clean(data) {
  if (!data || typeof data !== 'object' || data.version !== VERSION || !int(data.points, 1e7) || !int(data.shows, 1e6) || !Array.isArray(data.seen) || !Array.isArray(data.grades)) return null;
  return { version: VERSION, points: data.points, seen: known(data.seen), shows: data.shows, grades: data.grades.filter(show).slice(-GRADES_KEPT).map((g) => ({ grade: String(g.grade), level: g.level })) };
}

// Was ein Browser beim Beitreten schickt, und was der Host davon glaubt
export const profileOf = (p) => ({ level: levelOf(p.points).level, seen: [...p.seen] });
export const cleanProfile = (x) => ({ level: Number.isInteger(x?.level) && x.level >= 1 && x.level <= 99 ? x.level : 1, seen: known(x?.seen) });

// result: { rubrics, grade, level, met }. Liefert den neuen Stand und was sich geändert hat
export function gain(progress, result) {
  // Ohne eine 1 begrenzt cap() den Gewinn, der Anteil wächst mit der Länge der Sendung
  const whole = parseInt(result.grade, 10) === 1, most = Math.round(cap(result.rubrics) * cost(levelOf(progress.points).level));
  const points = whole ? earned(result) : Math.min(most, earned(result)), seen = known([...progress.seen, ...result.met]);
  const next = { version: VERSION, points: progress.points + points, seen, shows: progress.shows + 1, grades: [...progress.grades, { grade: result.grade, level: result.level }].slice(-GRADES_KEPT) };
  const before = levelOf(progress.points), after = levelOf(next.points);
  return { progress: next, gain: { points, before, after, unlocked: unlockedBetween(before.level, after.level) } };
}

// Vorschlag für die Komplexität: das niedrigste Level der Crew plus eins, höchstens das des Hosts und höchstens MAX_LEVEL
export function suggestComplexity(players, hostLevel) {
  const cap = Math.min(MAX_LEVEL, hostLevel), low = players.reduce((a, p) => (p.level < a.level ? p : a), players[0]);
  const value = Math.min(cap, (low?.level ?? cap) + 1);
  const reason = value === (low?.level ?? 0) + 1 ? `weil ${low.name} auf Level ${low.level} ist`
    : cap === MAX_LEVEL && hostLevel > MAX_LEVEL ? 'mehr gibt es nicht' : 'höher geht es mit deinem Level nicht';
  return { value, reason };
}
// Nach zwei Sendungen derselben Stufe: zweimal 2 oder besser eine höher, zweimal 5 oder schlechter eine tiefer. Sonst null
export function suggestStufe(grades) {
  const [a, b] = grades.slice(-2);
  if (!b || a.level !== b.level) return null;
  const notes = [a, b].map((g) => parseInt(g.grade, 10)), i = STUFEN.indexOf(b.level);
  const to = notes.every((n) => n <= 2) ? STUFEN[i + 1] : notes.every((n) => n >= 5) ? STUFEN[i - 1] : null;
  return to ? { level: to, reason: notes[0] <= 2 ? 'zwei gute Sendungen in Folge' : 'zwei schwere Sendungen in Folge' } : null;
}

// ---------- Speichern und Sichern ----------
// FNV-1a. Verhindert das Ändern im Editor, mehr nicht: Wer den Code liest, kommt vorbei
function sum(text) {
  let h = 0x811c9dc5;
  for (const c of SALT + text) h = Math.imul(h ^ c.codePointAt(0), 0x01000193) >>> 0;
  return h.toString(16);
}
export function serialize(progress) {
  const data = clean(progress);
  return JSON.stringify({ type: TYPE, data, sum: sum(JSON.stringify(data)) });
}
// { progress } oder { error: 'size' | 'json' | 'type' | 'sum' }
export function parse(text) {
  if (new TextEncoder().encode(text).length > MAX_FILE) return { error: 'size' };
  let file;
  try { file = JSON.parse(text); } catch { return { error: 'json' }; }
  if (file?.type !== TYPE) return { error: 'type' };
  const progress = clean(file.data);
  if (!progress) return { error: 'type' };
  return file.sum === sum(JSON.stringify(file.data)) ? { progress } : { error: 'sum' };
}
export function load(storage) {
  try { return parse((storage ?? globalThis.localStorage).getItem(KEY) ?? '').progress ?? fresh(); } catch { return fresh(); }
}
export function save(progress, storage) {
  try { (storage ?? globalThis.localStorage).setItem(KEY, serialize(progress)); return true; } catch { return false; }
}
