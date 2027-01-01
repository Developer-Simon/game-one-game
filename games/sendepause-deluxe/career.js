// Erfahrung im Browser: Stand lesen und schreiben, den Gewinn der letzten Sendung merken und aufs Kreisblatt zeichnen. Der Speicher wird hereingereicht, DOM nur in renderXp.
import { gain, load, NAMES, profileOf, save } from './progress.js';
import { pack } from '../../core/savefile.js';

// Lädt die Sicherungsdatei der ganzen Kiste und merkt sich den Zeitpunkt für die Startseite
function saveBackup(doc, storage) {
  const url = URL.createObjectURL(new Blob([pack(storage)], { type: 'application/json' }));
  const a = Object.assign(doc.createElement('a'), { href: url, download: 'game-one-game-spielstand.json' });
  doc.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  try { globalThis.localStorage?.setItem('savedAt', new Date().toISOString()); } catch { /* egal, dann steht dort nichts */ }
}

export function createCareer({ storage, testing = false } = {}) {
  let last = null, asked = false, shown = null;

  // Was der Host und die Crew von uns wissen: Level und gesehene Rubriken
  const profile = () => profileOf(load(storage));

  // Am Ende einer Sendung. Der Testraum zählt nie. Liefert das neue Profil, sonst null
  function record(newspaper) {
    if (testing || !newspaper?.xp) return null;
    const { xp } = newspaper;
    const result = gain(load(storage), { rubrics: xp.rubrics, met: xp.met, grade: newspaper.grade, level: newspaper.level });
    save(result.progress, storage);
    if (!asked) { // einmal fragen, ob der Browser den Speicher behalten darf
      asked = true;
      try { globalThis.navigator?.storage?.persist?.()?.catch?.(() => {}); } catch { /* egal, dann eben nicht */ }
    }
    last = result.gain;
    return profileOf(result.progress);
  }

  // Die gespeicherten Sendungen, die neueste zuletzt
  const history = () => [...load(storage).grades];

  // Zeichnet den letzten Gewinn in box, einmal je Gewinn: Die Punkte zählen hoch, die Leiste füllt sich.
  // Beim Aufstieg läuft sie erst voll, dann steht das neue Level da und sie beginnt von vorn
  function renderXp(box) {
    if (!box) return;
    box.hidden = !last;
    if (!last || shown === last) return;
    shown = last;
    const { points, before, after, unlocked } = last, up = after.level > before.level;
    const doc = box.ownerDocument, win = doc.defaultView;
    const calm = !!win?.matchMedia?.('(prefers-reduced-motion: reduce)').matches || !box.animate;
    const el = (tag, props = {}, ...children) => { const e = Object.assign(doc.createElement(tag), props); e.append(...children); return e; };
    const count = el('strong', { className: 'points', textContent: `+${calm ? points : 0}` });
    const level = el('b', { textContent: `Level ${calm ? after.level : before.level}` });
    const rest = `noch ${after.need - after.into} bis Level ${after.level + 1}`;
    const left = el('span', { textContent: calm || !up ? rest : '' });
    const bar = el('i');
    const [from, to] = [before.into / before.need, after.into / after.need];
    bar.style.transform = `scaleX(${to})`;
    const chips = unlocked.length ? [el('p', { className: 'news' }, 'Neu freigeschaltet'), el('ul', { className: 'chips' }, ...unlocked.map((k, n) => {
      const chip = el('li', { textContent: NAMES[k] });
      chip.style.animationDelay = `${(up ? 1250 : 700) + n * 60}ms`;
      return chip;
    }))] : [];
    // Nach einem Levelaufstieg lohnt sich die Sicherung: der Spielstand liegt nur in diesem Browser
    const backup = up ? [el('button', { type: 'button', className: 'backup', onclick: () => saveBackup(doc, storage) }, 'Spielstand sichern')] : [];
    box.replaceChildren(el('p', { className: 'head' }, el('span', {}, 'Erfahrung'), count), el('p', { className: 'rank' }, level, left), el('div', { className: 'bar' }, bar), ...chips, ...backup);
    if (calm) return;

    // Erst wenn das Blatt da ist (delay), dann füllen. ease-out: Der Anfang antwortet sofort
    const fill = (a, b, duration, delay) => bar.animate([{ transform: `scaleX(${a})` }, { transform: `scaleX(${b})` }], { duration, delay, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'both' });
    if (!up) fill(from, to, 700, 350);
    else {
      fill(from, 1, 500, 350).finished.then(() => {
        level.textContent = `Level ${after.level}`;
        left.textContent = rest;
        level.animate([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 300, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
        fill(0, to, 600, 100);
      }).catch(() => {}); // abgebrochen, weil das Blatt neu gebaut wurde
    }
    const start = win.performance.now() + 350;
    const tick = (now) => {
      const k = Math.min(1, Math.max(0, (now - start) / 700));
      count.textContent = `+${Math.round(points * (1 - (1 - k) ** 3))}`;
      if (k < 1) win.requestAnimationFrame(tick);
    };
    win.requestAnimationFrame(tick);
  }

  return { profile, record, renderXp, history };
}
