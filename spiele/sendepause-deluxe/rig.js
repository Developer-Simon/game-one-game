// Geschicklichkeit des Gasts: Turm halten und im Takt jonglieren. Läuft auf seinem Rechner, damit Verzögerung im Netz nicht stört.
// send('lean', x) und send('drop') gehen an den Host. beat() zählt Schläge der Musik
export function createRig(send, beat) {
  let lean = 0, speed = 0, sentAt = 0, judged = null, hit = null, misses = 0, size = 1;
  const reach = () => 0.34 - 0.03 * size; // je mehr in der Luft, desto genauer
  const miss = () => { if (++misses >= 3) { misses = 0; send('drop'); } };
  return {
    reset() { lean = speed = misses = 0; judged = hit = null; },
    // Liefert die Stelle auf der Anzeige, -1 = links (A) bis 1 = rechts (D)
    step(st, dt, now, left, right) {
      if (st.act === 'tower') {
        const n = st.tower.length;
        if (!n) { lean = speed = 0; return 0; }
        speed += (lean * (0.8 + n * 0.8) + Math.sin(now * 0.0013) * 0.12 * n + Math.sin(now * 0.0031) * 0.08 * n + (right - left) * 4.2) * dt;
        speed *= Math.exp(-1.4 * dt);
        lean += speed * dt;
        if (Math.abs(lean) >= 1) { lean = speed = 0; send('drop'); }
        if (now - sentAt > 200) { sentAt = now; send('lean', lean); }
        return lean;
      }
      if (st.act !== 'juggle') return null;
      size = st.air.length;
      const b = beat(), due = Math.floor(b - reach()); // dieser Schlag ist vorbei
      judged ??= due;
      if (due > judged) { if (hit !== due) miss(); judged = due; }
      return -Math.cos(Math.PI * b);
    },
    key(side) {
      const b = beat(), k = Math.round(b);
      if (Math.abs(b - k) < reach() && side === (k % 2 ? 1 : -1) && hit !== k) { hit = k; misses = 0; return true; }
      miss();
      return false;
    },
  };
}
