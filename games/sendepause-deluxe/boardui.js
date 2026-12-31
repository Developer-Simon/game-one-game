// Emote-Rad: Q halten, aus der Mitte in eine Kategorie ziehen, weiter in den Fächer, loslassen.
// Dazu das Fenster zum Laden der eigenen Sounds.
import { BOARD } from '../../core/soundboard/board.js';
import { EMOTES } from '../../core/gestures/emotes.js';
import { CATEGORIES, RADIUS, aim, heading } from '../../core/soundboard/wheel.js';
import { addFiles, clearMemes, loadStored, memes, onMemes } from './memes.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
const HOLD = 160; // ms bis das Rad erscheint
const face = (b) => [el('span', { className: 'icon', ariaHidden: 'true' }, b.icon), el('span', { className: 'name' }, b.name)];
const entry = (id) => (id.startsWith('emote:') ? EMOTES[Number(id.slice(6))] : BOARD.find((b) => b.id === id));

// Ringstück als SVG-Pfad, Winkel im Uhrzeigersinn von oben
function wedge(from, to, inner, outer) {
  const at = (a, r) => `${(Math.sin(a) * r).toFixed(1)} ${(-Math.cos(a) * r).toFixed(1)}`, big = to - from > Math.PI ? 1 : 0;
  return `M${at(from, outer)}A${outer} ${outer} 0 ${big} 1 ${at(to, outer)}L${at(to, inner)}A${inner} ${inner} 0 ${big} 0 ${at(from, inner)}Z`;
}
const path = (d, className) => { const e = document.createElementNS('http://www.w3.org/2000/svg', 'path'); e.setAttribute('d', d); e.setAttribute('class', className); return e; };
const place = (node, a, r) => { node.style.left = `${Math.sin(a) * r}px`; node.style.top = `${-Math.cos(a) * r}px`; return node; };

export function createSoundboard({ send, preview, volume, setVolume }) {
  const board = $('board'), wheel = $('wheel'), svg = $('wheelShape'), labels = $('wheelLabels'), dot = $('boardDot'), dialog = $('soundsDialog');
  let timer = 0, open = false, sticky = false, x = 0, y = 0, scale = 1, category = -1, item = -1;

  // Ring mit den Kategorien
  const step = Math.PI * 2 / CATEGORIES.length, gap = 0.012;
  const sectors = CATEGORIES.map((c, i) => {
    const shape = path(wedge(heading(i) - step / 2 + gap, heading(i) + step / 2 - gap, RADIUS.dead + 4, RADIUS.ring - 4), 'sector');
    const label = place(el('div', { className: 'spoke' }, ...face(c)), heading(i), (RADIUS.dead + RADIUS.ring) / 2);
    svg.append(shape); labels.append(label);
    return [shape, label];
  });
  // Der Fächer wird für die offene Kategorie neu gebaut
  const fan = el('div', { className: 'fan' }), slices = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  svg.append(slices); labels.append(fan);
  let leaves = [];
  function spread(i) {
    slices.textContent = ''; fan.textContent = ''; leaves = [];
    if (i < 0) return;
    const items = CATEGORIES[i].items, part = Math.PI / items.length;
    leaves = items.map((id, k) => {
      const from = heading(i) - Math.PI / 2 + k * part;
      const shape = path(wedge(from + gap / 2, from + part - gap / 2, RADIUS.ring, RADIUS.out), 'leaf');
      const label = place(el('div', { className: 'spoke item' }, ...face(entry(id))), from + part / 2, (RADIUS.ring + RADIUS.out) / 2 + (items.length > 8 ? (k % 2 ? 40 : -30) : 6));
      label.classList.toggle('backup', !id.startsWith('emote:') && !memes.has(id));
      slices.append(shape); fan.append(label);
      return [shape, label];
    });
    // wächst aus der Mitte in die Richtung der Kategorie
    for (const node of [slices, fan]) node.animate(matchMedia('(prefers-reduced-motion: reduce)').matches ? [{ opacity: 0 }, { opacity: 1 }]
      : [{ opacity: 0, transform: 'scale(.82)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 180, easing: 'cubic-bezier(.22, 1, .36, 1)' });
  }
  const light = (pair, on) => pair?.forEach((n) => n.classList.toggle('picked', on));
  function pick(next) {
    // In der Totzone bleibt der Fächer stehen, damit man umgreifen kann
    if (next.category >= 0 && next.category !== category) {
      light(sectors[category], false);
      category = next.category; item = -1;
      light(sectors[category], true);
      spread(category);
    }
    if (next.item !== item) {
      light(leaves[item], false);
      item = next.item;
      light(leaves[item], true);
    }
    $('boardName').textContent = item >= 0 ? entry(CATEGORIES[category].items[item]).name : CATEGORIES[category]?.name ?? '';
  }
  const point = () => { dot.style.transform = `translate(${x}px, ${y}px)`; pick(aim(x, y, category)); };
  const chosen = () => (item >= 0 ? CATEGORIES[category].items[item] : null);

  function show(click = false) {
    clearTimeout(timer); timer = 0;
    open = true; sticky = click; x = 0; y = 0;
    board.hidden = false;
    board.classList.toggle('sticky', click);
    scale = Math.min(1, (Math.min(innerWidth, innerHeight) - 8) / (RADIUS.out * 2 + 40));
    wheel.style.setProperty('--fit', scale);
    point();
  }
  function hide() {
    clearTimeout(timer); timer = 0;
    open = false;
    board.hidden = true;
    light(sectors[category], false);
    category = -1; item = -1;
    spread(-1);
  }
  // Mit freiem Mauszeiger (Lobby): zeigen und klicken
  const follow = (e) => { if (!sticky || !open) return; const r = wheel.getBoundingClientRect(); x = (e.clientX - r.left) / scale; y = (e.clientY - r.top) / scale; point(); };
  board.onpointermove = follow;
  board.onclick = (e) => {
    if (!sticky) return;
    follow(e);
    if (chosen()) { send(chosen()); hide(); } else if (Math.hypot(x, y) > RADIUS.out || Math.hypot(x, y) < RADIUS.dead) hide();
  };
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) hide(); });

  // ---------- Laden ----------
  const list = $('soundList'), note = $('soundNote');
  const slots = BOARD.map((b) => el('button', { type: 'button', className: 'tile', onclick: () => preview(b.id) }, ...face(b)));
  list.append(...slots);
  function refresh() {
    BOARD.forEach((b, i) => {
      const has = memes.has(b.id);
      slots[i].classList.toggle('backup', !has);
      slots[i].title = has ? 'Original anhören' : `Ersatzstimme anhören, es fehlt ${b.id}.mp3`;
    });
    const count = `${memes.size} von ${BOARD.length}`;
    $('soundCount').textContent = count;
    for (const b of document.querySelectorAll('.openSounds small')) b.textContent = count;
    $('soundClear').hidden = !memes.size;
  }
  onMemes(refresh);
  refresh();
  loadStored();

  async function load(files) {
    if (!files.length) return;
    note.textContent = 'Lädt …';
    const { added, unmatched, kept } = await addFiles(files);
    note.textContent = [
      `${added} ${added === 1 ? 'Sound' : 'Sounds'} zugeordnet.`,
      unmatched.length ? `Ohne Platz: ${unmatched.join(', ')}. Die Dateien müssen so heißen wie im Discord.` : '',
      kept ? '' : 'Der Browser speichert hier nichts, nach dem Neuladen sind sie weg.',
    ].filter(Boolean).join(' ');
  }
  const input = $('soundFiles');
  input.onchange = () => { load([...input.files]); input.value = ''; };

  // Das Fenster wächst aus dem Knopf, der es öffnet, und geht auf demselben Weg wieder
  function openDialog(from) {
    disarm();
    const r = from?.getBoundingClientRect();
    dialog.style.setProperty('--from-x', r ? `${r.left + r.width / 2 - innerWidth / 2}px` : '0px');
    dialog.style.setProperty('--from-y', r ? `${r.top + r.height / 2 - innerHeight / 2}px` : '0px');
    if (!dialog.open) dialog.showModal();
  }
  for (const b of document.querySelectorAll('.openSounds')) b.onclick = () => openDialog(b);
  for (const b of document.querySelectorAll('.openBoard')) b.onclick = () => show(true);
  $('soundDone').onclick = () => dialog.close();
  dialog.onclick = (e) => { if (e.target === dialog) dialog.close(); };
  $('memeVolume').value = volume();
  $('memeVolume').oninput = () => setVolume(Number($('memeVolume').value));

  // Alles entfernen erst beim zweiten Druck
  let armed = 0;
  const disarm = () => { clearTimeout(armed); armed = 0; $('soundClear').textContent = 'Alle entfernen'; };
  $('soundClear').onclick = () => {
    if (armed) { disarm(); clearMemes(); note.textContent = 'Alle Sounds entfernt.'; return; }
    $('soundClear').textContent = 'Wirklich entfernen?';
    armed = setTimeout(disarm, 3500);
  };

  // Dateien dürfen irgendwo aufs Fenster gezogen werden
  const hasFiles = (e) => e.dataTransfer?.types.includes('Files');
  addEventListener('dragover', (e) => { if (hasFiles(e)) { e.preventDefault(); openDialog(); dialog.classList.add('over'); } });
  addEventListener('dragleave', (e) => { if (!e.relatedTarget) dialog.classList.remove('over'); });
  addEventListener('drop', (e) => { if (!hasFiles(e)) return; e.preventDefault(); dialog.classList.remove('over'); load([...e.dataTransfer.files]); });

  return {
    get open() { return open; },
    // Q gedrückt: erst nach einem Moment oder bei der ersten Mausbewegung erscheint das Rad
    hold() { if (!open && !timer) timer = setTimeout(show, HOLD); },
    move(dx, dy) {
      if (timer) show();
      if (!open) return false;
      x += dx / scale; y += dy / scale;
      const far = Math.hypot(x, y) / RADIUS.out;
      if (far > 1) { x /= far; y /= far; }
      point();
      return true;
    },
    // Q losgelassen. true: es war nur ein kurzes Antippen
    release() {
      if (timer) { hide(); return true; }
      if (open && !sticky) { if (chosen()) send(chosen()); hide(); }
      return false;
    },
    cancel: hide,
  };
}
