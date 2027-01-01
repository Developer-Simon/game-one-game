// Die Werbepause als Retro-Fernsehkarte, nur auf dem Canvas gezeichnet. t: Sekunden seit Beginn der Pause, calm: ein ruhiges Standbild (reduced motion).
const RED = '#ff2a3a', DARK = '#b3102a', YELLOW = '#ffd23f';
const TICKER = ['Jetzt neu: Nichts!', 'Miau Royal – auch ohne Katze', 'Bleiben Sie dran, wir haben keine andere Wahl', 'Fit mit Ziege – Springen ohne Grund'];
const RAYS = 16, SPIN = 0.12, SCROLL = 90, SPRING = 0.6, GAP = 90, TOP = 310;
const font = (px, weight = 700) => `${weight} ${px}px system-ui, sans-serif`;

// Überschwingende Feder: startet bei 0, geht über 1 hinaus und setzt sich bei 1 ab
const easeOutBack = (p) => { const k = 1.70158, q = p - 1; return 1 + (k + 1) * q ** 3 + k * q ** 2; };

function star(c, x, y, r) {
  c.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  c.closePath();
  c.fill();
}

export function drawAdCard(c, W, HH, t = 0, calm = false) {
  const cx = W / 2, cy = 150, R = Math.hypot(W, HH);
  const spin = calm ? 0 : t * SPIN;
  const bob = calm ? 0 : Math.sin(t * 2.5) * 6 * Math.min(1, t / SPRING); // sanftes Auf und Ab, erst nach dem Einspringen
  c.save();
  c.textAlign = 'center';
  c.textBaseline = 'middle';

  // Sonnenstrahlen: zwei warme Rottöne, ab und zu ein gelber Strahl
  c.fillStyle = DARK;
  c.fillRect(0, 0, W, HH);
  const step = Math.PI * 2 / RAYS;
  for (let i = 0; i < RAYS; i++) {
    const a0 = spin + i * step, a1 = a0 + step, gelb = i % 8 === 0;
    c.globalAlpha = gelb ? 0.35 : 1;
    c.fillStyle = gelb ? YELLOW : i % 2 ? RED : DARK;
    c.beginPath();
    c.moveTo(cx, cy);
    c.lineTo(cx + Math.cos(a0) * R, cy + Math.sin(a0) * R);
    c.lineTo(cx + Math.cos(a1) * R, cy + Math.sin(a1) * R);
    c.closePath();
    c.fill();
  }
  c.globalAlpha = 1;

  // Weicher Rand
  const vig = c.createRadialGradient(cx, cy, HH * 0.3, cx, cy, R * 0.62);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.6)');
  c.fillStyle = vig;
  c.fillRect(0, 0, W, HH);

  // WERBUNG: federt ein, dann ein sanftes Auf und Ab, mit dunklem Schatten
  const s = calm ? 1 : easeOutBack(Math.min(1, t / SPRING));
  c.save();
  c.translate(cx, cy + bob);
  c.scale(Math.max(0, s), Math.max(0, s));
  c.font = font(120, 900);
  c.fillStyle = '#3a0008';
  c.fillText('WERBUNG', 7, 7);
  c.fillStyle = '#fff';
  c.fillText('WERBUNG', 0, 0);
  c.restore();

  // Darunter: der Satz und drei Punkte, die nacheinander voll werden
  c.font = font(48, 600);
  c.fillStyle = '#fff';
  c.fillText('Gleich geht es weiter', cx, cy + 90 + bob * 0.5);
  const filled = calm ? 3 : Math.floor((t % 1.8) / 0.5);
  for (let i = 0; i < 3; i++) {
    c.beginPath();
    c.arc(cx + (i - 1) * 30, cy + 140 + bob * 0.5, 9, 0, Math.PI * 2);
    c.fillStyle = i < filled ? '#fff' : 'rgba(255,255,255,0.3)';
    c.fill();
  }

  // Laufband unten, Sterne als Trenner
  c.fillStyle = '#11131c';
  c.fillRect(0, TOP, W, HH - TOP);
  c.fillStyle = YELLOW;
  c.fillRect(0, TOP, W, 4);
  c.font = font(28, 800);
  c.textAlign = 'left';
  const widths = TICKER.map((line) => c.measureText(line).width);
  const loop = widths.reduce((sum, w) => sum + w + GAP, 0);
  const offset = calm ? 0 : (t * SCROLL) % loop;
  for (let n = -1; n <= 2; n++) {
    let x = 20 - offset + n * loop;
    TICKER.forEach((line, i) => {
      if (x < W && x + widths[i] > 0) {
        c.fillStyle = '#fff';
        c.fillText(line, x, TOP + 26);
        c.fillStyle = YELLOW;
        star(c, x + widths[i] + GAP / 2, TOP + 25, 12);
      }
      x += widths[i] + GAP;
    });
  }

  // Weißer Blitz in den ersten 250 ms
  if (!calm && t < 0.25) {
    c.fillStyle = `rgba(255,255,255,${(0.85 * (1 - t / 0.25)).toFixed(3)})`;
    c.fillRect(0, 0, W, HH);
  }
  c.restore();
}
