// Loop-Maschine: Der Loop läuft im Kreis, jede Runde wird eine neue Spur mit einer anderen künstlichen Person
import { applause, asPerson, hasVoice } from './disguise.js';
import { cut, findSound, loudness } from './recorder.js';

const el = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
const QUIET = 0.004; // leisere Runden zählen nicht als Spur

// save(samples) liefert true, wenn gespeichert wurde
export function createLoop({ c, microphone, out, seconds, claps, style, save, close, status }) {
  const rate = c.sampleRate, speaker = c.createGain(), layers = [];
  let length = Math.round(seconds * rate), first = 0, wanted = false, take = null, pass = -1, made = 0, frame = 0, closed = false;
  speaker.connect(out);
  const clock = () => (c.currentTime * rate - first) / length;
  // Was man hört, ist schon etwas älter, und das Mikrofon braucht auch einen Moment
  const delay = () => Math.round(((c.outputLatency || 0) + (c.baseLatency || 0) + 0.01) * rate);

  const bar = el('i'), rec = el('button', { className: 'main', textContent: 'Aufnahme starten' }), rows = el('div', { className: 'layers' }), state = el('strong', {}, 'Bereit');
  const kind = el('select', { ariaLabel: 'Nächste Spur' }, el('option', { value: 'voice', textContent: 'Stimme' }), el('option', { value: 'claps', textContent: 'Klatschen' }));
  const size = el('select', { ariaLabel: 'Länge' }, ...[1.5, 2, 2.5, 3, 4, 5, 6].map((s) => el('option', { value: s, textContent: `${String(s).replace('.', ',')} s` })));
  const undo = el('button', { textContent: 'Letzte Spur weg' }), done = el('button', { className: 'main', textContent: 'Mix übernehmen' });
  kind.value = claps ? 'claps' : 'voice';
  size.value = seconds;

  const start = (layer) => {
    const s = layer.source = c.createBufferSource(), t = c.currentTime + 0.03, at = ((t * rate - first) % length + length) % length;
    s.buffer = layer.buffer;
    s.loop = true;
    s.connect(layer.gain).connect(speaker);
    s.start(t, at / rate);
  };
  const remove = (layer) => { layer.source.stop(); layer.gain.disconnect(); layers.splice(layers.indexOf(layer), 1); show(); };
  const show = () => {
    size.disabled = layers.length > 0 || wanted;
    undo.disabled = done.disabled = !layers.length;
    rows.replaceChildren(...layers.map((layer) => {
      const level = el('input', { type: 'range', min: 0, max: 1.5, step: 0.05, value: layer.gain.gain.value });
      level.oninput = () => { layer.gain.gain.value = level.value; };
      return el('div', { className: 'take' }, el('span', {}, layer.name), el('label', {}, 'Lautstärke', level), el('button', { textContent: 'Löschen', onclick: () => remove(layer) }));
    }));
  };
  const finish = (raw) => {
    if (loudness(raw, rate) < QUIET) return;
    // Klingt eine Klatschspur nach Stimme, wird sie vorsichtshalber auch verfremdet, außer bei „Ungefiltert“
    const voice = kind.value === 'voice' || (style() !== 'none' && hasVoice(raw, rate)), d = voice || style() === 'none' ? asPerson(raw, rate, made, style()) : applause(raw, rate, 4, false);
    let top = 0;
    for (const x of d) top = Math.max(top, Math.abs(x));
    if (!top) return;
    const fade = rate * 0.004;
    for (let i = 0; i < d.length; i++) d[i] *= 0.5 / top * Math.min(1, i / fade, (d.length - i) / fade);
    const buffer = c.createBuffer(1, length, rate), gain = c.createGain();
    buffer.copyToChannel(d, 0);
    const layer = { name: `Spur ${++made}, ${voice ? 'Stimme' : 'Klatschen'}${style() === 'none' ? ', ungefiltert' : ''}`, buffer, gain };
    layers.push(layer);
    start(layer);
    show();
  };

  microphone.onData((at, data) => {
    frame = at - delay();
    for (let i = 0; i < data.length; i++) {
      const pos = frame + i - first;
      if (pos < 0) continue;
      const now = Math.floor(pos / length);
      if (now !== pass) {
        pass = now;
        if (take) { const raw = take; setTimeout(() => { if (!closed) finish(raw); }); }
        take = wanted ? new Float32Array(length) : null;
      }
      if (take) take[pos % length] = data[i];
    }
  });

  rec.onclick = () => {
    wanted = !wanted;
    if (wanted && !layers.length) { first = Math.round((c.currentTime + 1) * rate); pass = -1; take = null; } // leerer Loop: in einer Sekunde geht es los
    rec.textContent = wanted ? 'Aufnahme beenden' : 'Aufnahme starten';
    show();
  };
  size.onchange = () => { length = Math.round(size.value * rate); first = Math.round(c.currentTime * rate); pass = -1; take = null; };
  undo.onclick = () => remove(layers.at(-1));
  const stop = () => { closed = true; clearInterval(timer); microphone.onData(null); for (const l of layers) l.source.stop(); speaker.disconnect(); close(); };
  done.onclick = async () => {
    const mix = new Float32Array(length);
    for (const l of layers) { const d = l.buffer.getChannelData(0); for (let i = 0; i < length; i++) mix[i] += d[i] * l.gain.gain.value; }
    done.disabled = true;
    if (await save(cut(mix, rate, findSound(mix, rate)))) stop(); else done.disabled = false;
  };
  const timer = setInterval(() => {
    const x = clock();
    bar.style.transform = `scaleX(${x < 0 ? 0 : x % 1})`;
    bar.classList.toggle('rec', !!take);
    state.textContent = x < 0 ? 'Gleich geht es los …' : take ? (wanted ? `Nimmt Spur ${made + 1} auf` : 'Letzte Runde läuft') : wanted ? 'Wartet auf den Loop-Anfang' : layers.length ? 'Loop läuft' : 'Bereit';
  }, 40);
  first = Math.round(c.currentTime * rate);
  show();
  status('Bitte Kopfhörer benutzen, sonst nimmt das Mikrofon den Loop mit auf.');
  return { stop, view: el('div', { className: 'loop' },
    el('p', {}, 'Jede Runde wird eine neue Spur, jedes Mal als andere Person. Mach einfach weiter, bis es voll genug klingt. Kopfhörer aufsetzen.'),
    el('div', { className: 'round' }, bar), el('div', { className: 'edit' }, rec, state, el('label', {}, 'Nächste Spur', kind), el('label', {}, 'Länge', size)),
    rows, el('div', { className: 'edit' }, done, undo, el('button', { textContent: 'Verwerfen', onclick: stop }))) };
}
