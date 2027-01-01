// Looks of the people in the scene: skin tones, hair styles and the look derived from a player's name and color.
// Pure data and functions: no three.js, no DOM.
export const SKINS = ['#f0bd99', '#e3a47c', '#c98659', '#9a5f3c', '#6f422b', '#f6cdb0'];
export const HAIRS = ['short', 'curly', 'bun', 'long', 'spiky'];
// Hair colors a player's name can roll, in the order of the roll
const ROLLED_HAIR = ['black', 'brown', 'blond', 'red', 'grey'];
// Skin tones in the order of the roll (that of SKINS), which is not the order the catalogue shows them in
const ROLLED_SKIN = ['peach', 'tan', 'bronze', 'brown', 'dark', 'light'];

// The catalogue of parts. The first option named is the fallback unless stated.
// Colors are hex; `shown(look)` hides a part that does not apply to the look.
export const FEATURES = [
  {
    id: 'style', name: 'Frisur', tab: 'head', fallback: 'short',
    options: [
      { id: 'short', name: 'Kurz' }, { id: 'curly', name: 'Locken' }, { id: 'bun', name: 'Dutt' },
      { id: 'long', name: 'Lang' }, { id: 'spiky', name: 'Stachelig' }, { id: 'ponytail', name: 'Zopf' },
      { id: 'braids', name: 'Flechtzöpfe' }, { id: 'undercut', name: 'Undercut' }, { id: 'mohawk', name: 'Irokese' },
      { id: 'bald', name: 'Glatze' },
    ],
  },
  {
    id: 'hair', name: 'Haarfarbe', tab: 'head', fallback: 'espresso',
    options: [
      { id: 'espresso', name: 'Espresso', color: '#3a2a20' }, { id: 'black', name: 'Schwarz', color: '#2a1d16' },
      { id: 'brown', name: 'Braun', color: '#6b3f22' }, { id: 'blond', name: 'Blond', color: '#d8b25e' },
      { id: 'red', name: 'Rot', color: '#a8452a' }, { id: 'grey', name: 'Grau', color: '#4a4d5c' },
      { id: 'chestnut', name: 'Kastanie', color: '#8a5230' }, { id: 'platinum', name: 'Platin', color: '#ece0c4' },
      { id: 'silver', name: 'Silber', color: '#b4b6c0' }, { id: 'pink', name: 'Pink', color: '#ff5fa8' },
      { id: 'blue', name: 'Blau', color: '#2f7de0' }, { id: 'green', name: 'Grün', color: '#3fae6a' },
    ],
    shown: (look) => look.style !== 'bald',
  },
  {
    id: 'eyes', name: 'Augen', tab: 'head', fallback: 'blue',
    options: [
      { id: 'blue', name: 'Blau', color: '#4a7bb0' }, { id: 'brown', name: 'Braun', color: '#5b3b22' },
      { id: 'green', name: 'Grün', color: '#4f7f4a' }, { id: 'grey', name: 'Grau', color: '#7d8894' },
      { id: 'amber', name: 'Bernstein', color: '#b5792a' }, { id: 'violet', name: 'Violett', color: '#7b5bb0' },
    ],
  },
  {
    id: 'skin', name: 'Haut', tab: 'head', fallback: 'peach',
    options: [
      { id: 'light', name: 'Hell', color: '#f6cdb0' },
      { id: 'peach', name: 'Pfirsich', color: '#f0bd99' }, { id: 'tan', name: 'Beige', color: '#e3a47c' },
      { id: 'bronze', name: 'Bronze', color: '#c98659' }, { id: 'brown', name: 'Braun', color: '#9a5f3c' },
      { id: 'dark', name: 'Dunkel', color: '#6f422b' },
    ],
  },
  {
    id: 'glasses', name: 'Brille', tab: 'head', fallback: 'none',
    options: [{ id: 'none', name: 'Ohne' }, { id: 'round', name: 'Rund' }],
  },
  {
    id: 'top', name: 'Oberteil', tab: 'clothes', fallback: 'plain',
    options: [{ id: 'plain', name: 'Pullover' }, { id: 'jacket', name: 'Jacke' }],
  },
  {
    id: 'shirt', name: 'Farbe oben', tab: 'clothes', fallback: 'crew',
    options: [
      { id: 'crew', name: 'Crewfarbe' }, { id: 'white', name: 'Weiß', color: '#f4f4f0' },
      { id: 'black', name: 'Schwarz', color: '#23242c' }, { id: 'grey', name: 'Grau', color: '#7d8290' },
      { id: 'navy', name: 'Marine', color: '#2b3f73' }, { id: 'petrol', name: 'Petrol', color: '#1f6f78' },
      { id: 'green', name: 'Grün', color: '#3d6b4f' }, { id: 'olive', name: 'Oliv', color: '#6f7138' },
      { id: 'mustard', name: 'Senf', color: '#d9a02f' }, { id: 'orange', name: 'Orange', color: '#e8863d' },
      { id: 'red', name: 'Rot', color: '#b8323c' }, { id: 'pink', name: 'Pink', color: '#e0609a' },
      { id: 'purple', name: 'Violett', color: '#7a4b8f' },
    ],
  },
  {
    id: 'cloth', name: 'Stoff', tab: 'clothes', fallback: 'weave',
    options: [
      { id: 'weave', name: 'Gewebt' }, { id: 'knit', name: 'Strick' },
      { id: 'denim', name: 'Jeans' }, { id: 'velvet', name: 'Samt' },
    ],
  },
  {
    id: 'tie', name: 'Krawatte', tab: 'clothes', fallback: 'none',
    options: [
      { id: 'none', name: 'Ohne' }, { id: 'yellow', name: 'Gelb', color: '#ffd23f' },
      { id: 'red', name: 'Rot', color: '#c21f3a' }, { id: 'blue', name: 'Blau', color: '#2f5f9e' },
      { id: 'green', name: 'Grün', color: '#2f7d4f' }, { id: 'purple', name: 'Violett', color: '#6a3fa0' },
      { id: 'black', name: 'Schwarz', color: '#1c1d24' },
    ],
    shown: (look) => look.top === 'jacket',
  },
  {
    id: 'pants', name: 'Hose', tab: 'clothes', fallback: 'midnight',
    options: [
      { id: 'midnight', name: 'Mitternacht', color: '#23283a' }, { id: 'black', name: 'Schwarz', color: '#1b1c22' },
      { id: 'jeans', name: 'Jeansblau', color: '#3f5f8f' }, { id: 'grey', name: 'Grau', color: '#6b6f7c' },
      { id: 'beige', name: 'Beige', color: '#b59f78' }, { id: 'brown', name: 'Braun', color: '#5a4030' },
      { id: 'olive', name: 'Oliv', color: '#555a33' }, { id: 'wine', name: 'Weinrot', color: '#7a2f4f' },
      { id: 'white', name: 'Weiß', color: '#e6e4dc' }, { id: 'teal', name: 'Petrol', color: '#1f6f78' },
    ],
  },
];

const FEATURE_BY_ID = new Map(FEATURES.map((f) => [f.id, f]));

function optionOf(featureId, id) {
  const feature = FEATURE_BY_ID.get(featureId);
  return feature.options.find((o) => o.id === id) ?? feature.options.find((o) => o.id === feature.fallback);
}

// Every player gets a fixed look from name and color, the same on every screen.
// Only the old parts are rolled; the new ones take their fallback, so nobody's look shifts.
export function lookFor(name, color) {
  let n = 7;
  for (const c of name + color) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  const hair = ROLLED_HAIR[(n >>> 8) % ROLLED_HAIR.length];
  const hairHex = optionOf('hair', hair).color;
  return {
    style: HAIRS[(n >>> 4) % HAIRS.length],
    hair,
    eyes: ['blue', 'brown', 'green'][(hairHex.length + hairHex.charCodeAt(2)) % 3],
    skin: ROLLED_SKIN[n % ROLLED_SKIN.length],
    glasses: (n >>> 12) % 3 === 0 ? 'round' : 'none',
    top: 'plain',
    shirt: 'crew',
    cloth: 'weave',
    tie: 'none',
    pants: 'midnight',
  };
}

// A look from untrusted data: every feature present, unknown values replaced by the fallback.
// Returns null when the value is not a plain object. Always a new object.
export function cleanLook(value) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const look = {};
  for (const f of FEATURES) {
    const v = Object.hasOwn(value, f.id) ? value[f.id] : undefined;
    look[f.id] = typeof v === 'string' && f.options.some((o) => o.id === v) ? v : f.fallback;
  }
  if (look.top !== 'jacket') look.tie = 'none';
  return look;
}

// The look as the scene draws it: hex colors, booleans for the on/off parts.
export function dress(look, color) {
  return {
    shirt: look.shirt === 'crew' ? color : optionOf('shirt', look.shirt).color,
    pants: optionOf('pants', look.pants).color,
    skin: optionOf('skin', look.skin).color,
    hair: optionOf('hair', look.hair).color,
    eyes: optionOf('eyes', look.eyes).color,
    style: look.style,
    cloth: look.cloth,
    glasses: look.glasses === 'round',
    jacket: look.top === 'jacket',
    tie: look.tie === 'none' ? undefined : optionOf('tie', look.tie).color,
    bald: look.style === 'bald',
  };
}
