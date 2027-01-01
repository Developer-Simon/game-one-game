// Die Quote: Erfolge zählen weniger, je höher sie steht, und ohne Störung zieht Ruhe sie zur Mitte
export const PULL = 0.004;
export const CURVE = [[50, 1], [75, 0.5], [90, 0.2], [100, 0]];

// Wie viel ein Erfolg bei dieser Quote noch zählt (linear zwischen den Punkten der Kurve)
export function worth(rating) {
  if (rating <= CURVE[0][0]) return CURVE[0][1];
  for (let i = 1; i < CURVE.length; i++) {
    const [x1, y1] = CURVE[i];
    if (rating <= x1) { const [x0, y0] = CURVE[i - 1]; return y0 + (y1 - y0) * (rating - x0) / (x1 - x0); }
  }
  return CURVE.at(-1)[1];
}

// Änderung in sec Sekunden: von oben immer zur Mitte, von unten nur wenn calm
export function pull(rating, sec, calm) {
  const d = rating - 50;
  if (d > 0 || (d < 0 && calm)) return -PULL * d * sec;
  return 0;
}
