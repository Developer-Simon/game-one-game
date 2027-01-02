// Notfall-Werbepause: Eine überzogene Crew ruft sie aus. Die Uhren stehen still, die Quote sinkt, bis alle bereit sind. Danach helfen die Leute, die noch offen sind. Reine Regeln, kein DOM.
import { overdue, tasks } from './overtime.js';
import { stageOf } from './stages.js';
import * as standin from './standin.js';
import * as change from './change.js';
import { EMOTES } from '../../core/gestures/emotes.js';
import { moveEnd, segmentAt } from './rundown.js';
import { HELP, rescueMishap } from './mishaps.js';

export const ANNOUNCE = 5000, COUNT = 5000;
export const DRAIN = { easy: 0.15, normal: 0.25, hard: 0.4 }; // Punkte je Sekunde, ohne Faktor für die Crewgröße
const STOPS = ['boss', 'sneeze', 'curse', 'applause']; // laufen nur Sekunden und dürfen nicht halb eingefroren werden
const BACK = 60_000, AIR = 5000; // die Hilfe zählt von einer Minute vor der Pause bis fünf Sekunden danach

export const canCall = (s) => s.phase === 'running' && !s.pre && !s.ad && overdue(s).length > 0 && !s.mishaps.some((m) => STOPS.includes(m.type));
export const onBreak = (s) => s.ad?.phase === 'on' || s.ad?.phase === 'count';

// Der Knopf am Regiepult. Gebundene Spieler kommen hier nicht hin, das regelt rules.js
export function act(ctx, p, name) {
  if (name !== 'adbreak' || !canCall(ctx.s)) return false;
  ctx.s.ad = { phase: 'announce', left: ANNOUNCE, total: ANNOUNCE, ready: [] };
  ctx.say('Der Moderator kündigt die Werbepause an.', false, 'adbreak');
  ctx.speak('hostAd', Math.floor(ctx.random() * 2));
  return true;
}

// Die Uhren der Aufgaben laufen in der Pause nicht weiter: dt wird vor jedem Tick wieder dazugezählt
export function freeze(s, dt) {
  if (Number.isFinite(s.stage?.left)) s.stage.left += dt;
  if (s.standin) { if (s.standin.gap > 0) s.standin.gap += dt; else s.standin.left += dt; }
  if (s.change?.phase === 'on') s.change.left += dt;
  for (const m of s.mishaps) m.left += dt;
  if (s.leaving) s.leaving.at += dt;
  moveEnd(s, segmentAt(s.rundown, s.t).n, dt);
}

const everyone = (s) => s.players.length > 0 && s.players.every((p) => s.ad.ready.includes(p.id));

const THUMBS = EMOTES.findIndex((e) => e.id === 'thumbs');
// Will gerade jemand diese Geste sehen? Das Quiz ein Zeichen, der Tisch eine Geste, der Zaubertrick eine Ablenkung vom Gast
const wanted = (s, p) => (s.standin?.phase === 'play' && s.standin.who === p.id && s.standin.emote === THUMBS)
  || (s.stage?.kind === 'contest' && s.stage.sign === THUMBS && !s.stage.who.includes(p.id)) || (s.stage?.act === 'magic' && s.stage.who === p.id);

// Daumen hoch schaltet die eigene Bereitschaft um. Alle bereit startet den Countdown, wer zurücknimmt, bricht ihn ab.
// true: Die Geste ist damit erledigt. Alle anderen Zeichen laufen normal weiter, die Crew arbeitet ja
export function emoted(ctx, p, id) {
  const { s } = ctx, ad = s.ad;
  if (!ad || id !== 'thumbs') return false;
  ad.ready = ad.ready.includes(p.id) ? ad.ready.filter((x) => x !== p.id) : [...ad.ready, p.id];
  if (ad.phase === 'count' && !everyone(s)) Object.assign(ad, { phase: 'on', left: 0, total: 0 });
  else if (ad.phase === 'on' && everyone(s)) Object.assign(ad, { phase: 'count', left: COUNT, total: COUNT });
  return !wanted(s, p);
}

// Die Rettung: Jede offene Aufgabe wird von der Crew aus erledigt, kostet Punkte und gibt an, wer einspringt
const rescueOf = (s, key) => {
  if (key === 'standin') return standin.rescue;
  if (key === 'stage') return stageOf(s)?.rescue;
  if (key === 'change') return change.rescue;
  const m = s.mishaps.find((x) => x.id === key);
  return m && HELP[m.type] ? (ctx) => rescueMishap(ctx, m) : undefined; // Pannen, die bleiben
};
function finish(ctx) {
  const { s } = ctx, late = overdue(s).map((t) => t.key);
  ctx.rescued(late);
  s.ad = null; // zuerst, damit die Kosten der Rettung zählen
  let help = null;
  for (const key of late) {
    const r = rescueOf(s, key)?.(ctx);
    if (r && !help) help = { ...r, from: s.t - BACK, until: s.t + AIR };
  }
  if (help) s.help = help;
  ctx.speak('hostAdBack', Math.floor(ctx.random() * 2));
}

// Karten: Vor der Pause der Hinweis am Pult, in der Pause der Stand, danach die Bereitschaft
export function cards(v, id, here) {
  const ad = v.ad;
  if (!ad) {
    const long = overdue(v).some((t) => -t.left >= 10_000);
    return here === 'control' && canCall(v) && long ? [{ key: 'adCall', text: 'Ihr hängt fest? Der mittlere Knopf rechts an der Wand ruft die Notfall-Werbepause aus, wenn du ihn hältst.' }] : [];
  }
  if (ad.phase === 'announce') return [{ key: 'adAnnounce', text: 'Der Moderator kündigt die Werbepause an.', bar: ad.left / ad.total }];
  if (ad.phase === 'count') return [{ key: 'adCount', text: 'Gleich sind wir wieder auf Sendung!', bar: ad.left / ad.total }];
  const open = tasks(v)[0];
  return [
    { key: 'adOn', kind: 'freeze', text: `Notfall-Werbepause. Die Quote sinkt, bis ihr weitermacht. Daumen hoch (Taste 2), wenn du bereit bist. Bisher ${ad.ready.length} von ${v.players.length}.` },
    open ? { key: 'adOpen', text: `Noch offen: ${open.name}. Startet ihr jetzt, übernimmt ${open.helper}.` } : { key: 'adOpen', text: 'Alles erledigt. Es kann weitergehen.' },
  ];
}

export function tick(ctx, dt) {
  const { s } = ctx, ad = s.ad;
  if (!ad) return;
  ctx.score(-DRAIN[s.difficulty] * dt / 1000, true); // die Pause kostet auch dann, wenn alles läuft
  if (ad.phase === 'announce') { ad.left -= dt; if (ad.left <= 0) Object.assign(ad, { phase: 'on', left: 0, total: 0 }); }
  if (ad.phase === 'on' && everyone(s)) Object.assign(ad, { phase: 'count', left: COUNT, total: COUNT });
  if (ad.phase === 'count') { ad.left -= dt; if (ad.left <= 0) finish(ctx); }
}
