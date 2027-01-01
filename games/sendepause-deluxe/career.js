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

  // Zeichnet den letzten Gewinn in box. Die Leiste läuft vom alten zum neuen Stand, einmal je Gewinn
  function renderXp(box) {
    if (!box) return;
    box.hidden = !last;
    if (!last || shown === last) return;
    shown = last;
    const { points, before, after, unlocked } = last;
    const doc = box.ownerDocument;
    const el = (tag, props = {}, ...children) => { const e = Object.assign(doc.createElement(tag), props); e.append(...children); return e; };
    const fraction = (s) => s.into / s.need;
    const bar = el('i');
    bar.style.transform = `scaleX(${fraction(before)})`;
    const level = after.level > before.level ? `Level ${before.level} → ${after.level}` : `Level ${after.level}`;
    const news = unlocked.length ? [el('p', {}, `Neu: ${unlocked.map((k) => NAMES[k]).join(', ')}`)] : [];
    // Nach einem Levelaufstieg lohnt sich die Sicherung: der Spielstand liegt nur in diesem Browser
    const backup = after.level > before.level ? [el('button', { type: 'button', onclick: () => saveBackup(doc, storage) }, 'Spielstand sichern')] : [];
    box.replaceChildren(el('p', {}, el('strong', {}, `Erfahrung +${points}`)), el('p', {}, level), el('div', { className: 'bar' }, bar), ...news, ...backup);
    bar.getBoundingClientRect(); // der Startwert muss stehen, bevor die Leiste läuft
    bar.style.transform = `scaleX(${fraction(after)})`;
  }

  return { profile, record, renderXp, history };
}
