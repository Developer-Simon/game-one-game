// Looks of the people in the scene: skin tones, hair styles and the look derived from a player's name and color.
// Pure data and functions: no three.js, no DOM.
export const SKINS = ['#f0bd99', '#e3a47c', '#c98659', '#9a5f3c', '#6f422b', '#f6cdb0'];
export const HAIRS = ['short', 'curly', 'bun', 'long', 'spiky'];
const HAIR_COLORS = ['#2a1d16', '#6b3f22', '#d8b25e', '#a8452a', '#4a4d5c'];

// Every player gets a fixed look from name and color, the same on every screen
export function lookFor(name, color) {
  let n = 7;
  for (const c of name + color) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return { shirt: color, skin: SKINS[n % SKINS.length], style: HAIRS[(n >>> 4) % HAIRS.length], hair: HAIR_COLORS[(n >>> 8) % 5], glasses: (n >>> 12) % 3 === 0 };
}
