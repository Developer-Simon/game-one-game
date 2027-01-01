// The emote wheel: a ring of categories inside, and behind it, in the drag direction, a fan spanning 180 degrees
export const CATEGORIES = [
  { name: 'Standard', icon: '👋', items: ['emote:0', 'emote:1', 'emote:2', 'emote:3', 'emote:4', 'emote:5'] },
  { name: 'Lob', icon: '👌', items: ['geil-gemacht', 'in-der-tat', 'flammkuchen'] },
  { name: 'Ärger', icon: '🤬', items: ['man', 'du-dumme-sau', 'leck-mich-doch', 'hast-du-n-problem', 'guck-dir-die-scheisse-an', 'bauer-hermann', 'aufgabenverweigerung'] },
  { name: 'Random', icon: '🎲', items: ['180', 'combi', 'unfall', 'das-war-rot', 'ok-garmin', 'oryls', 'knabemalz', 'half-horse-half-man', 'brennende-schiffe', 'kaufland', 'hammerschmidt'] },
  { name: 'Drama', icon: '🚨', items: ['uwe', 'here-we-go-again', 'habicht'] },
  { name: 'Spott', icon: '😏', items: ['nicht-so-gut-gelaufen', 'brotaufstrich', 'stop-it', 'wie-alt-bist-du', 'haha-nein', 'forza'] },
  { name: 'Pardon', icon: '🙏', items: ['saui'] },
];
// Sizes in pixels at full size: dead zone, outer edge of the category ring, outer edge of the fan
export const RADIUS = { dead: 34, ring: 138, out: 290 };
const SECTOR = Math.PI * 2 / CATEGORIES.length;

// Angles clockwise from the top, centre of a category
export const heading = (category) => category * SECTOR;

// What is under the pointer? x, y from the wheel centre, open: the category whose fan is open
export function aim(x, y, open = -1) {
  const r = Math.hypot(x, y);
  if (r < RADIUS.dead) return { category: -1, item: -1 };
  const angle = Math.atan2(x, -y), under = (Math.round(angle / SECTOR) + CATEGORIES.length) % CATEGORIES.length;
  if (r <= RADIUS.ring) return { category: under, item: -1 };
  const category = open < 0 ? under : open, n = CATEGORIES[category].items.length;
  const off = Math.atan2(Math.sin(angle - heading(category)), Math.cos(angle - heading(category)));
  return { category, item: Math.abs(off) > Math.PI / 2 ? -1 : Math.min(n - 1, Math.floor((off + Math.PI / 2) / (Math.PI / n))) };
}
