// Host and guest protocol for a room. No DOM and no network import here:
// the caller passes `open`, which creates or joins the room (see net.js).

import { createLooks } from './looks.js';

const MAX_DT = 250; // a background tab may pause for long; never advance the game more than this at once

// Worker-driven interval, so it keeps running when the tab is in the background
export function startClock(periodMs, fn) {
  const clock = new Worker(URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${periodMs})`])));
  let last = performance.now();
  clock.onmessage = () => {
    const now = performance.now();
    fn(Math.min(MAX_DT, now - last));
    last = now;
  };
  return clock;
}

export function hostSession({ game, open, onView, onReady = () => {}, onError = () => {}, looks = createLooks(), look = null }) {
  let n = 0;
  if (look) looks.set('host', look);
  const publish = () => {
    const v = game.view();
    for (const p of game.s.players) {
      if (p.id === 'host') onView(v, 'host');
      else net.send(p.id, { t: 'view', v, id: p.id });
    }
  };
  // Sends the looks once: everyone known to the newcomer, and the newcomer's own look to the others
  const share = (id, value) => {
    const stored = looks.set(id, value), record = looks.all();
    if (Object.keys(record).length === 0) return;
    net.send(id, { t: 'looks', looks: record });
    if (!stored) return;
    for (const p of game.s.players) if (p.id !== 'host' && p.id !== id) net.send(p.id, { t: 'looks', looks: { [id]: stored } });
  };
  const net = open({
    onReady: (code) => onReady(code),
    onMessage: (id, m) => {
      if (m?.t === 'move') return game.move(id, m);
      if (m?.t === 'join') {
        if (game.join(id, m.name, m.profile ?? null)) share(id, m.look);
        else net.send(id, { t: 'full' });
      }
      if (m?.t === 'act') game.act(id, m.what, m.value);
      publish();
    },
    onLeave: (id) => { looks.remove(id); game.leave(id); publish(); },
    onError,
  });
  return {
    act(what, value) { game.act('host', what, value); publish(); },
    move(msg) { game.move('host', msg); },
    publish,
    step(ms) {
      const wasRunning = game.s.phase === 'running';
      game.tick(ms);
      if (wasRunning && (++n % 2 === 0 || game.s.phase !== 'running')) publish();
      net.dropStale();
    },
  };
}

export function joinSession({ open, onReady = () => {}, onView, onFull = () => {}, onLeave = () => {}, onError = () => {}, looks = createLooks() }) {
  const session = {
    join(name, look, profile) { net.send({ t: 'join', name, ...(look && { look }), ...(profile && { profile }) }); },
    act(what, value) { net.send({ t: 'act', what, value }); },
    move(msg) { net.send({ t: 'move', ...msg }); },
  };
  const net = open({
    onReady: () => onReady(session),
    onMessage: (m) => {
      if (m?.t === 'looks') looks.merge(m.looks);
      if (m?.t === 'view') {
        if (Array.isArray(m.v?.players)) looks.keep(m.v.players.map((p) => p.id));
        onView(m.v, m.id);
      }
      if (m?.t === 'full') onFull();
    },
    onLeave: () => { looks.clear(); onLeave(); },
    onError,
  });
  return session;
}
