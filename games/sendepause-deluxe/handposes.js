// Hand poses for this game: holding the mic or the camera, passing the mic, the goat.
// Returns undefined for every other state, so the core poses decide.
export function handGoals({ item, offer, goat, hold }, { REST, age }) {
  if (item && offer) return [{ p: [0.142, -0.1, -0.59], f: [-0.2, 0.05, -1], n: [-1, 0, 0.2], shape: 'grip' }, REST]; // das Mikro hinüberhalten
  if (item) return [
    { p: [0.262, -0.185 + (hold ? Math.sin(age * 30) * 0.004 : 0), -0.4], f: [-0.2, 0.05, -1], n: [-1, 0, 0.2], shape: 'grip' },
    hold ? { p: [-0.05, -0.15, -0.4], f: [-0.6, 0.1, -0.8], n: [-0.8, 0, 0.6], shape: 'grip' } : REST,
  ];
  if (goat) return [{ p: [0.08, -0.17, -0.42], f: [-0.6, 0, -0.8], n: [0, -1, 0], shape: 'fist' }, { p: [0.03, -0.165, -0.35], f: [-0.65, 0, -0.75], n: [0, -1, 0], shape: 'fist' }];
}
