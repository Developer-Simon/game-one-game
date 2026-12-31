// Host and guest protocol for a room. No DOM and no network import here:
// the caller passes `open`, which creates or joins the room (see net.js).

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

export function hostSession({ game, open, onView, onReady = () => {}, onError = () => {} }) {
  let n = 0;
  const publish = () => {
    const v = game.view();
    for (const p of game.s.players) {
      if (p.id === 'host') onView(v, 'host');
      else net.send(p.id, { t: 'view', v, id: p.id });
    }
  };
  const net = open({
    onReady: (code) => onReady(code),
    onMessage: (id, m) => {
      if (m?.t === 'move') return game.move(id, m);
      if (m?.t === 'join' && !game.join(id, m.name)) net.send(id, { t: 'full' });
      if (m?.t === 'act') game.act(id, m.what, m.value);
      publish();
    },
    onLeave: (id) => { game.leave(id); publish(); },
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

export function joinSession({ open, onReady = () => {}, onView, onFull = () => {}, onLeave = () => {}, onError = () => {} }) {
  const session = {
    join(name) { net.send({ t: 'join', name }); },
    act(what, value) { net.send({ t: 'act', what, value }); },
    move(msg) { net.send({ t: 'move', ...msg }); },
  };
  const net = open({
    onReady: () => onReady(session),
    onMessage: (m) => {
      if (m?.t === 'view') onView(m.v, m.id);
      if (m?.t === 'full') onFull();
    },
    onLeave,
    onError,
  });
  return session;
}
