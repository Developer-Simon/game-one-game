// Startet das Spiel samt Klanglabor und legt Aufnahmen in recordings/ ab. Nur auf diesem Rechner erreichbar.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { BOARD } from '../../../core/soundboard/board.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), core = path.resolve(root, '../../core'), folder = path.join(root, 'recordings'), listFile = path.join(folder, 'list.json');
// Vom Klangmodell erzeugte Vorschläge, siehe audio-workshop/audio.sh
const ideas = path.resolve(root, '../../audio-workshop/output'), IDEA = /^sfx_([a-zA-Z]+)_(\d+)\.wav$/;
const PORT = Number(process.env.PORT ?? 8090), HOSTS = [`localhost:${PORT}`, `127.0.0.1:${PORT}`];
// Lokale Erweiterung, liegt nicht im Repo: <lokal>/schnittplatz/server.mjs beantwortet alles unter /schnittplatz/
const lokal = path.resolve(process.env.LOKAL ?? path.join(root, 'lokal'));
const extension = await import(pathToFileURL(path.join(lokal, 'schnittplatz', 'server.mjs'))).then((m) => m.default).catch(() => null);
const TYPES = { '.js': 'text/javascript', '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.wav': 'audio/wav', '.mp3': 'audio/mpeg' };
const MAX = 20_000_000;

const readList = async () => JSON.parse(await fs.readFile(listFile, 'utf8').catch(() => '{}'));
const writeList = (list) => fs.writeFile(listFile, JSON.stringify(list, null, 2) + '\n');
const number = (v, min, max) => { const n = Number(v); return Number.isFinite(n) ? Math.round(Math.min(max, Math.max(min, n)) * 1000) / 1000 : 1; };
async function body(req) {
  const parts = [];
  let size = 0;
  for await (const p of req) { if ((size += p.length) > MAX) throw new Error('Aufnahme zu groß'); parts.push(p); }
  return Buffer.concat(parts);
}

// { door: [{ file, id }] }. Die id enthält den Zeitstempel, damit neu erzeugte Klänge nicht als schon genommen gelten
async function listIdeas() {
  const out = {};
  for (const file of (await fs.readdir(ideas).catch(() => [])).sort()) {
    const name = file.match(IDEA)?.[1];
    if (name) (out[name] ??= []).push({ file, id: `${file}@${Math.round((await fs.stat(path.join(ideas, file))).mtimeMs)}` });
  }
  return out;
}

// Veto gegen gesprochene Texte: { "hostTalk-2": ["Tonfall"] }. Wer neu spricht, löscht den Eintrag
const vetoFile = path.join(root, 'speech', 'veto.json');
async function veto(line, reason) {
  if (!/^[a-zA-Z][a-zA-Z0-9]{0,29}-\d{1,3}$/.test(line) || !['Tonfall', 'Verzögert', 'Verkürzt', 'Inhalt'].includes(reason)) throw new Error('Ungültiges Veto');
  const all = JSON.parse(await fs.readFile(vetoFile, 'utf8').catch(() => '{}')), was = all[line] ?? [];
  const now = was.includes(reason) ? was.filter((r) => r !== reason) : [...was, reason];
  if (now.length) all[line] = now; else delete all[line];
  await fs.writeFile(vetoFile, JSON.stringify(all, null, 2) + '\n');
  // Ein Veto hebt die Abnahme wieder auf
  const ok = await readJson(okFile);
  if (now.length && ok[line]) await writeJson(okFile, { ...ok, [line]: false });
  return all;
}

// Abnahme neuer Sätze: { "hostShop-1": false }. Nur was hier steht, gilt als neu und bekommt den Knopf. Abnehmen löscht das Veto
const okFile = path.join(root, 'speech', 'approvals.json');
const readJson = async (file) => JSON.parse(await fs.readFile(file, 'utf8').catch(() => '{}'));
const writeJson = (file, data) => fs.writeFile(file, JSON.stringify(data, null, 2) + '\n');
async function approve(lines, ok) {
  const all = await readJson(okFile), vetoes = await readJson(vetoFile);
  if (!lines.length || !lines.every((l) => Object.hasOwn(all, l))) throw new Error('Unbekannter Satz');
  for (const l of lines) { all[l] = ok; if (ok) delete vetoes[l]; }
  await writeJson(okFile, all);
  if (ok) await writeJson(vetoFile, vetoes);
  return { approved: all, vetoes };
}

let queue = Promise.resolve(); // Änderungen nacheinander, damit die Liste heil bleibt
async function change(req, url) {
  const [, , name, file] = url.pathname.split('/'), q = url.searchParams;
  if (!/^[a-zA-Z]{1,30}$/.test(name ?? '') || (file && !new RegExp(`^${name}-\\d+\\.wav$`).test(file))) throw new Error('Ungültiger Name');
  const list = await readList(), takes = Object.hasOwn(list, name) ? list[name] : [];
  const settings = { rate: number(q.get('rate'), 0.25, 4), gain: number(q.get('gain'), 0, 8) };
  if (req.method === 'POST' && !file) {
    const wav = await body(req);
    if (wav.toString('latin1', 0, 4) !== 'RIFF') throw new Error('Keine WAV-Datei');
    const n = 1 + Math.max(0, ...takes.map((t) => Number(t.file.match(/-(\d+)\.wav$/)?.[1] ?? 0)));
    await fs.mkdir(folder, { recursive: true });
    await fs.writeFile(path.join(folder, `${name}-${n}.wav`), wav, { flag: 'wx' });
    const from = q.get('from');
    takes.push({ file: `${name}-${n}.wav`, ...settings, ...(from && IDEA.test(from.split('@')[0]) && from.length < 80 ? { from } : {}) });
  } else {
    const i = takes.findIndex((t) => t.file === file);
    if (i < 0) throw new Error('Aufnahme nicht gefunden');
    if (req.method === 'PATCH') Object.assign(takes[i], settings);
    else if (req.method === 'DELETE') { takes.splice(i, 1); await fs.rm(path.join(folder, file), { force: true }); }
    else throw new Error('Unbekannter Auftrag');
  }
  if (takes.length) list[name] = takes; else delete list[name];
  await writeList(list);
  return list;
}

http.createServer(async (req, res) => {
  const send = (code, type, data) => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-cache' }); res.end(data); };
  try {
    // Fremde Webseiten sollen hier nichts lesen oder speichern können
    if (!HOSTS.includes(req.headers.host)) return send(403, 'text/plain', 'Nur lokal');
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      if (req.headers.origin !== url.origin) return send(403, 'text/plain', 'Nur lokal');
      if (extension && url.pathname.startsWith('/schnittplatz/')) return await extension(req, url, { send, body, board: BOARD });
      const q = url.searchParams;
      const job = queue.then(() => url.pathname === '/veto' ? veto(q.get('line') ?? '', q.get('reason'))
        : url.pathname === '/approvals' ? approve(q.getAll('line'), q.get('ok') === '1') : change(req, url));
      queue = job.catch(() => {});
      return send(200, TYPES['.json'], JSON.stringify(await job));
    }
    if (extension && url.pathname.startsWith('/schnittplatz/')) return await extension(req, url, { send, body, board: BOARD });
    if (url.pathname === '/ideas/') return send(200, TYPES['.json'], JSON.stringify(await listIdeas()));
    const idea = url.pathname.match(/^\/ideas\/([^/]+)$/)?.[1];
    if (idea) return IDEA.test(idea) ? send(200, TYPES['.wav'], await fs.readFile(path.join(ideas, idea))) : send(404, 'text/plain', 'Unbekannt');
    // /core/ liegt im Repo neben dem Spiel und wird von dort ausgeliefert
    const shared = url.pathname.startsWith('/core/'), base = shared ? core : root;
    let file = path.join(base, decodeURIComponent(shared ? url.pathname.slice('/core'.length) : url.pathname));
    if (file !== base && !file.startsWith(base + path.sep)) return send(403, 'text/plain', 'Nein');
    if (url.pathname.endsWith('/')) file = path.join(file, 'index.html');
    send(200, TYPES[path.extname(file)] ?? 'application/octet-stream', await fs.readFile(file));
  } catch (e) {
    send(e.code === 'ENOENT' || e.code === 'EISDIR' ? 404 : 400, 'text/plain; charset=utf-8', e.message);
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Klanglabor: http://localhost:${PORT}/soundlab/\nSpiel:      http://localhost:${PORT}/\nBeenden mit Strg+C`));
