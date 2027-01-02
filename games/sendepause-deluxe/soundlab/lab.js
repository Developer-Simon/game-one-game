import { VOICES } from '../../../core/gestures/emotes.js';
import { barsOf, SONGS } from '../music.js';
import { audio, getMusic, getVolume, loadRecordings, play, playTake, rewind, setMusic, setMusicVolume, setRush, setVolume, songPlace, SOUNDS, unlock } from '../sounds.js';
import { cut, findSound, loudness, openMicrophone, toWav } from './recorder.js';
import { applause, CHARACTERS, disguise } from './disguise.js';
import { createLoop } from './loop.js';
import { WISHES } from './wishes.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
const status = (text) => { $('status').textContent = text; };
const PARTS = ['Begrüßung', 'Kochen', 'Studiogast', 'Finale', 'Lobby', 'Einspieler'];
const semitones = (rate) => Math.round(12 * Math.log2(rate) * 2) / 2;
let list = {}, ideas = {}, microphone = null, recording = null;

// ---------- Soundtrack ----------
let song = null;
SONGS.forEach((s, i) => $('songs').append(el('button', { textContent: `${PARTS[i]}: ${s.name}`, onclick: () => {
  unlock();
  song = song === i ? null : i;
  if (song !== null) rewind();
  setMusic(song);
  [...$('songs').children].forEach((b, k) => b.setAttribute('aria-pressed', k === song));
} })));
for (const [id, get, set] of [['music', getMusic, setMusicVolume], ['volume', getVolume, setVolume]]) { $(id).value = get(); $(id).oninput = () => set(Number($(id).value)); }
$('rush').oninput = () => setRush(Number($('rush').value));
setInterval(() => {
  if (song === null) { $('place').textContent = ''; return; }
  const bar = Math.floor(songPlace() / 16) % barsOf(SONGS[song]);
  $('place').textContent = `Abschnitt ${SONGS[song].form[Math.floor(bar / 8)][0]}, Takt ${bar % 8 + 1} von 8`;
}, 100);

$('style').value = localStorage.getItem('filter') ?? 'natural';
$('style').onchange = () => localStorage.setItem('filter', $('style').value);

// ---------- Mikrofon ----------
async function useMicrophone() {
  unlock();
  if (microphone) return true;
  try {
    let shown = 0;
    microphone = await openMicrophone(audio(), (top) => {
      shown = Math.max(top, shown * 0.94);
      $('meter').firstChild.style.transform = `scaleX(${Math.min(1, shown)})`;
      $('meter').classList.toggle('hot', shown > 0.97);
    });
    $('mic').disabled = true;
    $('mic').textContent = 'Mikrofon an';
    status('Bereit. Wird der Balken rot, geh etwas weiter weg.');
    return true;
  } catch (e) {
    status(`Kein Mikrofon: ${e.name === 'NotAllowedError' ? 'Zugriff im Browser erlauben' : e.message}`);
    return false;
  }
}
$('mic').onclick = useMicrophone;

// ---------- Aufnahmen ----------
async function server(method, path, settings, body) {
  const r = await fetch(`../recordings/${path}?${new URLSearchParams(settings ?? {})}`, { method, body }).catch(() => null);
  if (!r?.ok) { status(`Nicht gespeichert: ${r ? await r.text() : 'Läuft der Server noch?'} (npm run soundlab)`); return false; }
  list = await r.json();
  await loadRecordings();
  return true;
}

// So laut ist der erzeugte Klang. Daran wird die Aufnahme angeglichen
async function targetLevel(name) {
  const c = new OfflineAudioContext(1, 44_100 * 2, 44_100);
  SOUNDS[name](c, c.destination, 0);
  return loudness((await c.startRendering()).getChannelData(0), 44_100) || 0.2;
}
const slider = (label, props) => { const input = el('input', { type: 'range', ...props }); return [el('label', {}, label, input), input]; };

function editor(name, samples, filter, close) {
  const c = audio(), rate = c.sampleRate, canvas = el('canvas', { width: 1200, height: 160 }), range = findSound(samples, rate), draw = canvas.getContext('2d');
  const [pitchLabel, pitch] = slider('Tonhöhe', { min: -12, max: 12, step: 0.5, value: 0 }), [gainLabel, gain] = slider('Lautstärke', { min: 0.1, max: 3, step: 0.05, value: 1 });
  const voice = filter in CHARACTERS, who = el('select', { ariaLabel: 'Stimme' }, ...Object.entries(CHARACTERS).map(([id, c]) => el('option', { value: id, textContent: c.name })));
  if (voice) who.value = filter;
  const note = el('p'), raw = () => $('style').value === 'none';
  const paint = () => {
    const { width: w, height: h } = canvas, block = Math.max(1, Math.floor(samples.length / w));
    draw.clearRect(0, 0, w, h);
    for (let x = 0; x < w; x++) {
      let top = 0;
      for (let i = x * block; i < (x + 1) * block; i++) top = Math.max(top, Math.abs(samples[i] ?? 0));
      draw.fillStyle = x / w >= range[0] && x / w <= range[1] ? '#ff7a9e' : '#4a4c5a';
      draw.fillRect(x, h / 2 - top * h / 2, 1, Math.max(1, top * h));
    }
    draw.fillStyle = '#fff';
    for (const r of range) draw.fillRect(Math.min(w - 4, r * w - 2), 0, 4, h);
  };
  let side = 0;
  const drag = (e) => { const box = canvas.getBoundingClientRect(), x = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)); range[side] = side ? Math.max(x, range[0] + 0.01) : Math.min(x, range[1] - 0.01); paint(); };
  canvas.onpointerdown = (e) => { const box = canvas.getBoundingClientRect(), x = (e.clientX - box.left) / box.width; side = Math.abs(x - range[0]) < Math.abs(x - range[1]) ? 0 : 1; canvas.setPointerCapture(e.pointerId); drag(e); };
  canvas.onpointermove = (e) => { if (canvas.hasPointerCapture(e.pointerId)) drag(e); };
  // Dasselbe Ergebnis wird angehört und gespeichert, neu gerechnet nur nach einer Änderung
  let ready = null, readyFor = '';
  const result = async () => {
    note.textContent = !voice ? 'Bei Geräuschen wird keine Stimme verfremdet.' : raw() ? 'Ungefiltert: Gespeichert wird deine echte Stimme.' : 'Du hörst die verfremdete Fassung. Nur sie wird gespeichert.';
    who.disabled = raw();
    const key = [...range, who.value, pitch.value, $('style').value].join();
    if (key !== readyFor) {
      let d = cut(samples, rate, range);
      if (voice && !raw()) d = cut(disguise(d, rate, who.value, Number(pitch.value), $('style').value), rate, [0, 1]);
      if (filter === 'applause' && !raw()) d = cut(applause(d, rate), rate, [0, 1]);
      ready = { d, level: await targetLevel(name) / (loudness(d, rate) || 1) };
      readyFor = key;
    }
    return { d: ready.d, settings: { rate: voice && !raw() ? 1 : 2 ** (pitch.value / 12), gain: Math.min(4, ready.level) * gain.value } };
  };
  let playing = null;
  const listen = async () => {
    const { d, settings } = await result(), buffer = c.createBuffer(1, d.length, rate), out = c.createGain();
    buffer.copyToChannel(d, 0);
    out.gain.value = getVolume() / 100;
    out.connect(c.destination);
    playing?.disconnect();
    playing = out;
    playTake(c, out, c.currentTime + 0.02, name, { buffer, ...settings }, 0);
  };
  const end = () => { $('style').oninput = null; close(); };
  const save = el('button', { className: 'main', textContent: 'Übernehmen', onclick: async () => {
    save.disabled = true;
    const { d, settings } = await result();
    if (await server('POST', name, settings, toWav(d, rate))) { status('Gespeichert. Der Klang ist ab jetzt im Spiel.'); end(); } else save.disabled = false;
  } });
  $('style').oninput = listen;
  who.onchange = pitch.onchange = gain.onchange = listen;
  canvas.onpointerup = listen;
  paint();
  listen();
  return el('div', {}, canvas, note, el('div', { className: 'edit' }, el('button', { textContent: 'Anhören', onclick: listen }), ...(voice ? [el('label', {}, 'Stimme', who)] : []), pitchLabel, gainLabel, save, el('button', { textContent: 'Verwerfen', onclick: end })));
}

// Vorschläge vom Klangmodell: anhören, nehmen, wieder herausnehmen
let previewing = null;
async function prepareIdea(name, { file }) {
  const c = audio(), b = await c.decodeAudioData(await (await fetch(`../ideas/${file}`, { cache: 'no-cache' })).arrayBuffer()), raw = b.getChannelData(0);
  const d = cut(raw, c.sampleRate, findSound(raw, c.sampleRate));
  return { d, gain: Math.min(4, await targetLevel(name) / (loudness(d, c.sampleRate) || 1)) };
}
const numberOf = (idea) => Number(idea.file.match(/_(\d+)\./)[1]); // steht auch im Dateinamen
const ideaRow = (name, refresh) => (ideas[name] ?? []).toSorted((a, b) => numberOf(a) - numberOf(b)).map((idea) => {
  const taken = (list[name] ?? []).find((t) => t.from === idea.id);
  const take = el('button', { textContent: taken ? 'Im Spiel' : 'Nehmen', title: taken ? 'Klicken, um ihn wieder herauszunehmen' : '', onclick: async () => {
    unlock();
    take.disabled = true;
    const { d, gain } = taken ? {} : await prepareIdea(name, idea);
    const ok = taken ? await server('DELETE', `${name}/${taken.file}`) : await server('POST', name, { rate: 1, gain, from: idea.id }, toWav(d, audio().sampleRate));
    if (ok) status(taken ? 'Wieder herausgenommen.' : 'Übernommen. Lade das Spiel neu, um ihn dort zu hören.');
    refresh();
  } });
  take.setAttribute('aria-pressed', !!taken);
  return el('div', { className: 'idea' }, el('button', { textContent: `▶ ${numberOf(idea)}`, ariaLabel: `Vorschlag ${numberOf(idea)} anhören`, onclick: async () => {
    unlock();
    const c = audio(), { d, gain } = await prepareIdea(name, idea), out = c.createGain(), buffer = c.createBuffer(1, d.length, c.sampleRate);
    previewing?.disconnect();
    previewing = out;
    buffer.copyToChannel(d, 0);
    out.gain.value = getVolume() / 100;
    out.connect(c.destination);
    playTake(c, out, c.currentTime + 0.02, name, { buffer, gain }, 0);
  } }), take);
});

function wish([name, title, how, seconds, count, filter]) {
  const draft = el('div'), takes = el('div'), row = el('div', { className: 'ideas' }), counter = el('span', { className: 'count' });
  const refresh = () => {
    const mine = list[name] ?? [];
    counter.textContent = `${mine.length} von ${count}`;
    counter.classList.toggle('done', mine.length >= count);
    tally();
    row.replaceChildren(...(ideas[name] ? [el('small', {}, 'Vorschläge'), ...ideaRow(name, refresh)] : []));
    takes.replaceChildren(...mine.map((take) => {
      const [pitchLabel, pitch] = slider('Tonhöhe', { min: -12, max: 12, step: 0.5, value: semitones(take.rate) }), [gainLabel, gain] = slider('Lautstärke', { min: 0, max: Math.max(2, take.gain * 2), step: 0.01, value: take.gain });
      const settings = () => ({ rate: 2 ** (pitch.value / 12), gain: gain.value });
      pitch.onchange = gain.onchange = async () => { await server('PATCH', `${name}/${take.file}`, settings()); };
      return el('div', { className: 'take' }, el('code', {}, take.file), el('button', { textContent: 'Anhören', onclick: async () => {
        unlock();
        const c = audio(), out = c.createGain(), buffer = await c.decodeAudioData(await (await fetch(`../recordings/${take.file}`)).arrayBuffer());
        out.gain.value = getVolume() / 100;
        out.connect(c.destination);
        playTake(c, out, c.currentTime + 0.02, name, { buffer, rate: settings().rate, gain: Number(gain.value) }, 0);
      } }), pitchLabel, gainLabel, el('button', { textContent: 'Löschen', onclick: async () => { if (confirm(`${take.file} löschen?`) && await server('DELETE', `${name}/${take.file}`)) refresh(); } }));
    }));
  };
  const record = el('button', { className: 'main', textContent: 'Aufnehmen' });
  const stop = () => {
    clearTimeout(recording.timer);
    recording = null;
    record.textContent = 'Aufnehmen';
    const samples = microphone.stop();
    status('Weiße Striche ziehen, um zu kürzen.');
    if (samples.length) draft.replaceChildren(editor(name, samples, filter, () => { draft.replaceChildren(); refresh(); }));
  };
  record.onclick = async () => {
    if (recording) { if (recording.name === name) stop(); return; }
    if (song !== null) $('songs').children[song].click(); // Musik aus, sonst landet sie in der Aufnahme
    if (!await useMicrophone() || recording) return;
    microphone.start();
    recording = { name, timer: setTimeout(stop, 15_000) };
    record.textContent = 'Stopp';
    status(`Aufnahme läuft: ${title}`);
  };
  const group = ['crowd', 'murmur', 'applause'].includes(filter), loop = el('button', { className: 'main', textContent: 'Loop-Maschine' });
  if (group) record.className = '';
  loop.onclick = async () => {
    if (recording) return;
    if (song !== null) $('songs').children[song].click();
    if (!await useMicrophone() || recording) return;
    const c = audio(), out = c.createGain();
    out.gain.value = getVolume() / 100;
    out.connect(c.destination);
    recording = { name: `${name}-loop` }; // solange ist kein anderes Aufnehmen möglich
    loop.disabled = true;
    const machine = createLoop({ c, microphone, out, seconds, claps: filter === 'applause', style: () => $('style').value, status,
      save: async (d) => {
        const ok = await server('POST', name, { rate: 1, gain: Math.min(4, await targetLevel(name) / (loudness(d, c.sampleRate) || 1)) }, toWav(d, c.sampleRate));
        if (ok) status('Gespeichert. Der Klang ist ab jetzt im Spiel.');
        return ok;
      },
      close: () => { recording = null; loop.disabled = false; draft.replaceChildren(); out.disconnect(); refresh(); } });
    draft.replaceChildren(machine.view);
  };
  refreshers.push(refresh);
  return el('details', { className: 'wish' }, el('summary', {}, el('h3', {}, title), counter),
    el('div', { className: 'top' }, el('button', { textContent: 'So klingt es jetzt', onclick: () => { unlock(); play(name); } }), ...(group ? [loop] : []), record),
    el('p', {}, `${how} Etwa ${String(seconds).replace('.', ',')} s.`), row, draft, takes);
}

// ---------- Gesprochene Texte ----------
const coreSpeech = await fetch('/core/voices/speech/lines.json', { cache: 'no-cache' }).then((r) => r.json()).catch(() => ({}));
const speech = { ...coreSpeech, ...(await fetch('../speech/lines.json', { cache: 'no-cache' }).then((r) => r.json()).catch(() => ({}))) };
const speechFolder = (pool) => (pool in coreSpeech ? '/core/voices/speech/' : '../speech/');
const speaker = new Audio();
let vetoes = await fetch('../speech/veto.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
const vetoCount = () => { const n = Object.keys(vetoes).length; $('vetoes').textContent = n ? `${n} mit Veto` : ''; };
let approved = await fetch('../speech/approvals.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
const painters = []; // zeigen nach jedem Klick den neuen Stand
const repaint = () => { painters.forEach((p) => p()); vetoCount(); };
async function post(path, params) {
  const r = await fetch(`../${path}?${new URLSearchParams(params)}`, { method: 'POST' }).catch(() => null);
  if (!r?.ok) { status('Nicht gespeichert. Klanglabor neu starten: Strg+C, dann npm run soundlab'); return null; }
  return r.json();
}
const vetoButton = (line, reason) => {
  const b = el('button', { textContent: reason, title: { Tonfall: 'Klingt falsch betont oder nach der falschen Stimmung', Verzögert: 'Setzt zu spät ein oder wird zu langsam gesprochen', Verkürzt: 'Vorn oder hinten abgehackt', Inhalt: 'Der Text passt nicht' }[reason], onclick: async () => {
    const next = await post('veto', { line, reason });
    if (!next) return;
    vetoes = next;
    if (vetoes[line] && line in approved) approved[line] = false;
    repaint();
  } });
  painters.push(() => b.setAttribute('aria-pressed', !!vetoes[line]?.includes(reason)));
  return b;
};
async function approve(names, ok) {
  const next = await post('approvals', [...names.map((n) => ['line', n]), ['ok', ok ? '1' : '0']]);
  if (next) { ({ approved, vetoes } = next); repaint(); }
}
const approveButton = (line) => {
  const b = el('button', { onclick: () => approve([line], !approved[line]) });
  painters.push(() => { b.textContent = approved[line] ? 'Abgenommen' : 'Abnehmen'; b.setAttribute('aria-pressed', !!approved[line]); });
  return b;
};
const EMOTES = { wave: 'Winken', thumbs: 'Daumen hoch', facepalm: 'Facepalm', help: 'Hilfe', bow: 'Verbeugen', offer: 'High five anbieten', push: 'Schubsen' };
const TOPICS = { hostHello: 'Begrüßung zum Start', hostIntro: 'Begrüßung', hostCook: 'Kochen', hostTalk: 'Studiogast', hostFinale: 'Finale', hostGoat: 'Ziege', hostFire: 'Feuer', hostBlackout: 'Stromausfall', hostFan: 'Superfan', hostProp: 'Requisite fehlt', hostGrumble: 'Gemecker', hostCurse: 'Flüche', hostBridge: 'Überleitung', wrongProp: 'Falsche Requisite', noProp: 'Ohne Requisite', hostShop: 'Teleshopping', hostClip: 'Ankündigung der Einspieler', clip1: 'Miau Royal', clip2: 'Fit mit Ziege', clip3: 'Ihr Sender sucht Personal', duck: 'Gummiente', fish: 'Fisch', crown: 'Krone', pineapple: 'Ananas', hostCall: 'Gast aufrufen', hostMissing: 'Gast fehlt', hostQuiz: 'Kreuzverhör', hostMagic: 'Zaubertrick', hostTower: 'Turmbau', hostJuggle: 'Jonglieren', hostSpot: 'Aus Versehen im Bild', hostPraise: 'Lob nach dem Auftritt', hostChange: 'Umbau', hostSky: 'Himmel', hostWeather: 'Wetter', hostDesk: 'Quizpult', hostContest: 'Quizfragen', hostRight: 'Richtige Antwort', hostWrong: 'Falsche Antwort', hostLost: 'Keine Kamera', hostChef: 'Fremder Koch', hostCookCall: 'Aufruf Koch', hostSeller: 'Aufruf Verkäufer', hostFrog: 'Aufruf Wetterfrosch', hostTaste: 'Probieren', guest: 'Antworten', hostOut: 'Moderator geht an die Luft', hostBack: 'Moderator ist zurück', hostStreet: 'Wir schalten nach draußen', hostStreetCall: 'Aufruf Außenreporter', hostStreetEnd: 'Zurück im Studio', street: 'Leute auf der Straße', hostStreetReply: 'Antwort an die Straße', ask: 'Fragen der Crew', askLady: 'Fragen von Frau Krawuttke', hostWarm: 'Vorlauf mit Publikum', crowdWish: 'Rufe beim Jonglieren', hostAd: 'Werbepause', hostAdBack: 'Zurück aus der Werbung', hostWait: 'Überbrücken', hostProbe: 'Probe: Ansagen', hostProbeOops: 'Probe: Fehler', hostProbeDone: 'Probe: geschafft', hostProbeHint: 'Probe: Hinweisrufe', hostProbeMove: 'Probe: Umbau' };
const castOf = (pool) => EMOTES[pool] ? 'Emotes der Crew' : pool === 'guest' ? 'Studiogast' : pool === 'street' ? 'Passanten' : /^ask/.test(pool) ? 'Außenreporter' : pool === 'crowdWish' ? 'Publikum' : /^clip/.test(pool) ? 'Einspieler' : 'Moderator';
const spokenLine = (pool, all) => all.map((line, i) => {
    const name = `${pool}-${i + 1}`;
    return el('div', { className: 'line' }, el('button', { textContent: '▶', ariaLabel: 'Anhören', onclick: () => {
      speaker.src = `${speechFolder(pool)}${name}.mp3`;
      speaker.volume = getVolume() / 100;
      speaker.play().catch(() => status(`${name} ist noch nicht gesprochen.`));
    } }), el('code', {}, name, ...(EMOTES[pool] ? [el('small', {}, `${EMOTES[pool]}, ${VOICES[i % VOICES.length]}`)] : [])), el('span', {}, line.text ?? line),
    el('span', { className: 'veto' }, ...(name in approved ? [approveButton(name)] : []), 'Veto', ...['Tonfall', 'Verzögert', 'Verkürzt', 'Inhalt'].map((reason) => vetoButton(name, reason))));
});
// Jedes Thema klappt einzeln auf. Gibt es etwas abzunehmen, zeigt die Kopfzeile den Stand und einen Knopf für alle
const topic = ([pool, all]) => {
  const fresh = all.map((_, i) => `${pool}-${i + 1}`).filter((n) => n in approved), count = el('span', { className: 'count' });
  const approveAll = el('button', { textContent: 'Alle abnehmen', onclick: (e) => { e.preventDefault(); approve(fresh, true); } }); // sonst klappt das Thema mit um
  if (fresh.length) painters.push(() => {
    const done = fresh.filter((n) => approved[n]).length;
    count.textContent = `${done} von ${fresh.length} abgenommen`;
    count.classList.toggle('done', done === fresh.length);
    approveAll.disabled = done === fresh.length;
  });
  else count.textContent = `${all.length} Sätze`;
  const d = el('details', { className: 'topic' }, el('summary', {}, el('h4', {}, TOPICS[pool] ?? EMOTES[pool] ?? pool), count, ...(fresh.length ? [approveAll] : [])), ...spokenLine(pool, all));
  d.open = fresh.some((n) => !approved[n]); // nur wo noch etwas offen ist
  return d;
};
$('speech').append(...['Moderator', 'Einspieler', 'Studiogast', 'Passanten', 'Außenreporter', 'Publikum', 'Emotes der Crew'].map((cast) => el('details', { className: 'wish' }, el('summary', {}, el('h3', {}, cast)), ...Object.entries(speech).filter(([pool]) => castOf(pool) === cast).map(topic))));
// Wo neue Sätze stehen, ist von Anfang an aufgeklappt
for (const t of $('speech').querySelectorAll('.topic[open]')) t.parentElement.open = $('speech').closest('details').open = true;
painters.push(() => {
  const open = Object.values(approved).filter((ok) => !ok).length;
  $('fresh').textContent = open ? `${open} neu, noch abzunehmen` : '';
});
repaint();

const refreshers = [];
$('wishes').append(...WISHES.map(({ group, items }) => el('details', { className: 'group' }, el('summary', {}, el('h2', {}, group), el('span', { className: 'count' })), ...items.map(wish))));
const wished = new Set(WISHES.flatMap((g) => g.items.map(([name]) => name)));
$('others').append(...Object.keys(SOUNDS).filter((n) => !wished.has(n)).map((name) => el('button', { textContent: name, onclick: () => { unlock(); play(name); } })));
list = await fetch('../recordings/list.json', { cache: 'no-cache' }).then((r) => r.json()).catch(() => ({}));
ideas = await fetch('../ideas/').then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
function tally() { document.querySelectorAll('.group').forEach((g) => {
  const all = g.querySelectorAll('.wish').length, done = g.querySelectorAll('.wish .done').length, count = g.querySelector('.count');
  count.textContent = `${done} von ${all} fertig`;
  count.classList.toggle('done', done === all);
}); }
refreshers.forEach((r) => r());
// Fertiges startet eingeklappt, danach klappt nur noch der Mensch
for (const d of document.querySelectorAll('.group, .group .wish')) d.open = !d.querySelector(':scope > summary .done');
$('unfold').onclick = (e) => { // tut immer, was draufsteht
  const open = e.target.textContent === 'Alles aufklappen';
  for (const d of document.querySelectorAll('details')) d.open = open;
  e.target.textContent = open ? 'Alles einklappen' : 'Alles aufklappen';
};
