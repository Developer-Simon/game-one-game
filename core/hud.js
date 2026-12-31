// Shared HUD parts: a short message, task cards and the icon that floats up after an emote
const TOAST_TIME = 4500;

export function createToast(el) {
  let timer;
  return (text, kind = '') => {
    el.textContent = text;
    el.className = `glass shown ${kind}`;
    clearTimeout(timer);
    timer = setTimeout(() => el.classList.remove('shown'), TOAST_TIME);
  };
}

// Cards keep their element while their key stays, so nothing flickers. card = { key, text, kind, bar }
export function createCards(listEl) {
  const shown = new Map();
  return (cards) => {
    const seen = new Set();
    for (const { key, text, kind = '', bar } of cards) {
      seen.add(key);
      if (!shown.has(key)) {
        const li = document.createElement('li'), meter = document.createElement('div');
        li.className = `glass ${kind}`;
        meter.hidden = bar === undefined;
        meter.append(document.createElement('i'));
        li.append(document.createElement('span'), meter);
        shown.set(key, li);
        listEl.append(li);
      }
      const li = shown.get(key);
      li.firstChild.textContent = text;
      li.querySelector('i').style.transform = `scaleX(${bar ?? 1})`;
    }
    for (const [key, li] of shown) if (!seen.has(key)) { li.remove(); shown.delete(key); }
  };
}

const reduced = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

export function floatIcon(el, icon) {
  if (!icon) return;
  el.textContent = icon;
  el.getAnimations().forEach((a) => a.cancel());
  el.animate(reduced.matches ? [{ opacity: 1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }]
    : [{ opacity: 0, transform: 'translate(-50%, 1.5rem) scale(.6)' }, { opacity: 1, transform: 'translate(-50%, 0)', offset: 0.18 }, { opacity: 1, transform: 'translate(-50%, 0)', offset: 0.8 }, { opacity: 0, transform: 'translate(-50%, -.6rem)' }], { duration: 1300, easing: 'cubic-bezier(.22, 1, .36, 1)' });
}
