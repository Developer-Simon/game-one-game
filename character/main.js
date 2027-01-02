// The character editor page: the parts in the panel, the file actions, and the figure in the preview
import { createEditor } from './state.js';
import { createPreview } from './preview.js';
import { ICONS } from './icons.js';
import { MAX_FILE, backTarget, clearCharacter, fileName, loadCharacter, parseCharacter, saveCharacter, serialize } from '../core/character.js';
import { FEATURES, lookFor } from '../core/look.js';
import { PLAYER_COLORS } from '../core/players.js';
import { emoteButtons } from '../core/lobby.js';
import { lineOf, loadSounds, play, shout, unlock } from '../core/audio.js';
import { EMOTES, VOICES } from '../core/gestures/emotes.js';

const $ = (id) => document.getElementById(id);
const TEXT = {
  size: 'Die Datei ist zu groß für einen Character.',
  type: 'Das ist keine Character-Datei.',
  replaced: 'Geladen. Einzelne Teile kennt diese Version nicht und hat sie ersetzt.',
  failed: 'Dein Browser speichert den Character nicht. Sichere ihn als Datei.',
  noWebgl: 'Die Vorschau braucht einen Browser mit WebGL.',
  note: 'Der Raum gibt dir beim Beitritt eine Farbe. Kopfhörer und Namensschild tragen sie immer.',
};

const name = (() => {
  try {
    return localStorage.getItem('name') ?? '';
  } catch {
    return '';
  }
})();

const editor = createEditor({
  saved: loadCharacter(),
  rolled: lookFor(name, PLAYER_COLORS[0]),
  save: (look) => saveCharacter(look),
  clear: () => clearCharacter(),
});

let preview = null;
try {
  preview = createPreview($('view'), { panel: $('panel') });
} catch {
  preview = null;
}

// Say what happened. A failed save wins; without WebGL the notice stays when nothing else is said
function report(extra = '') {
  $('message').textContent = editor.failed ? TEXT.failed : extra || (preview ? '' : TEXT.noWebgl);
}

// One confirmation dialog for replacing and removing; resolves true on the confirm button
function ask(title, confirm) {
  const dialog = $('confirm');
  if (dialog.open) return Promise.resolve(false); // a second question while one is open: no answer for it
  $('confirmTitle').textContent = title;
  $('confirmOk').textContent = confirm;
  dialog.returnValue = ''; // Escape closes with the old value otherwise
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'ok'), { once: true });
  });
}

// ---------- The parts ----------
const groups = new Map(); // feature id -> fieldset

for (const feature of FEATURES) {
  const fieldset = document.createElement('fieldset');
  const legend = document.createElement('legend');
  const chosen = Object.assign(document.createElement('span'), { className: 'chosen' });
  legend.append(feature.name, ' ', chosen);
  fieldset.append(legend);
  const options = Object.assign(document.createElement('div'), { className: 'options' });
  fieldset.append(options);

  for (const option of feature.options) {
    const label = document.createElement('label');
    const input = Object.assign(document.createElement('input'), { type: 'radio', name: feature.id, value: option.id });
    input.addEventListener('change', () => {
      editor.choose(feature.id, option.id);
      report();
      sync();
    });
    if (option.color) {
      label.className = 'swatch';
      input.ariaLabel = option.name;
      label.title = option.name;
      label.style.setProperty('--c', option.color);
      label.append(input, document.createElement('span'));
    } else {
      label.className = 'chip';
      label.append(input, option.name);
      const icon = ICONS[feature.id]?.[option.id];
      if (icon) input.insertAdjacentHTML('afterend', `<svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>`);
    }
    if (feature.id === 'shirt' && option.id === 'crew') {
      label.classList.add('wide');
      options.append(label, Object.assign(document.createElement('p'), { className: 'note', textContent: TEXT.note }));
    } else {
      options.append(label);
    }
  }
  groups.set(feature.id, { fieldset, chosen, feature });
  $(feature.tab === 'clothes' ? 'tabClothes' : 'tabHead').append(fieldset);
}

// Shows the editor's look in the form, and the figure
function sync() {
  const look = editor.look;
  for (const { fieldset, chosen, feature } of groups.values()) {
    fieldset.hidden = !!feature.shown && !feature.shown(look);
    for (const input of fieldset.querySelectorAll('input')) input.checked = input.value === look[feature.id];
    chosen.textContent = feature.options.find((o) => o.id === look[feature.id])?.name ?? '';
  }
  $('undo').hidden = !editor.canUndo;
  $('remove').hidden = !editor.own;
  preview?.show(look);
}

// ---------- Tabs ----------
const tabs = [...document.querySelectorAll('[role=tab]')];

function showTab(tab) {
  for (const button of tabs) button.setAttribute('aria-selected', String(button.dataset.tab === tab));
  $('tabHead').hidden = tab !== 'head';
  $('tabClothes').hidden = tab !== 'clothes';
  preview?.focus(tab);
}
for (const button of tabs) button.addEventListener('click', () => showTab(button.dataset.tab));

// ---------- Actions ----------
$('random').addEventListener('click', () => {
  editor.random();
  report();
  sync();
});

$('undo').addEventListener('click', () => {
  editor.undo();
  report();
  sync();
});

$('remove').addEventListener('click', async () => {
  if (!(await ask('Eigenen Character entfernen?', 'Entfernen'))) return;
  editor.remove();
  report();
  sync();
});

$('save').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([serialize(editor.look)], { type: 'application/json' }));
  Object.assign(document.createElement('a'), { href: url, download: fileName(name) }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

// A file from the input or dropped on the page. Size first, then the content, then the question if a figure exists
async function load(file) {
  if (!file) return;
  if (file.size > MAX_FILE) {
    $('message').textContent = TEXT.size;
    return;
  }
  const result = parseCharacter(await file.text());
  if (result.error) {
    $('message').textContent = result.error === 'size' ? TEXT.size : TEXT.type;
    return;
  }
  if (editor.own && !(await ask('Deinen aktuellen Character ersetzen?', 'Ersetzen'))) return;
  editor.replace(result.look);
  report(result.replaced ? TEXT.replaced : '');
  sync();
}

$('load').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', () => {
  const file = $('file').files[0];
  $('file').value = ''; // the same file can be chosen again
  load(file);
});
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => {
  e.preventDefault();
  load(e.dataTransfer?.files[0]);
});

// ---------- Start ----------
$('back').href = backTarget(new URLSearchParams(location.search).get('back'), location.href);
// The emotes sound as in the games: a call in the first crew voice, or the figure sound where there is none
let emotedAt = 0;
function emote(index) {
  const now = performance.now();
  if (now - emotedAt < 600) return; // same pause as in the games
  emotedAt = now;
  preview?.gesture(index);
  const { id } = EMOTES[index], line = lineOf(id, VOICES.length * Math.floor(Math.random() * 2));
  if (line) shout(line); else play(id);
}
loadSounds();
for (const type of ['pointerdown', 'keydown']) addEventListener(type, unlock); // browsers allow sound only after input
emoteButtons($('lobbyEmotes'), emote);
showTab('head');
sync();
report();

if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { editor, preview });
