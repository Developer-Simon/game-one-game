import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hostSession } from './session.js';

// Fake net: records every send and how often stale guests were dropped
const fakeNet = () => {
  const net = { sent: [], dropped: 0, handlers: null };
  net.send = (id, msg) => net.sent.push({ id, msg });
  net.dropStale = () => { net.dropped++; };
  return net;
};

// Fake game: records calls, phase flips to 'over' when tick is told to end the round
const fakeGame = (players = []) => {
  const game = { calls: [], s: { phase: 'lobby', players }, ticksLeft: Infinity };
  game.join = (id, name) => { game.calls.push(['join', id, name]); game.s.players.push({ id, name }); return true; };
  game.leave = (id) => { game.calls.push(['leave', id]); };
  game.move = (id, msg) => { game.calls.push(['move', id, msg]); };
  game.act = (id, what, value) => { game.calls.push(['act', id, what, value]); };
  game.tick = (ms) => { game.calls.push(['tick', ms]); if (--game.ticksLeft <= 0) game.s.phase = 'over'; };
  game.view = () => ({ phase: game.s.phase });
  return game;
};

const setup = ({ game = fakeGame(), onView = () => {} } = {}) => {
  const net = fakeNet();
  const session = hostSession({ game, open: (h) => { net.handlers = h; return net; }, onView });
  return { game, net, session };
};

test('a guest who joins receives a view with its own id', () => {
  const views = [];
  const { game, net } = setup({ onView: (v, id) => views.push([v, id]) });
  net.handlers.onMessage('g1', { t: 'join', name: 'Anna' });
  assert.deepEqual(game.calls, [['join', 'g1', 'Anna']]);
  assert.deepEqual(net.sent, [{ id: 'g1', msg: { t: 'view', v: { phase: 'lobby' }, id: 'g1' } }]);
  assert.equal(views.length, 0);
});

test('a refused join answers full', () => {
  const game = fakeGame();
  game.join = () => false;
  const { net } = setup({ game });
  net.handlers.onMessage('g2', { t: 'join', name: 'Bert' });
  assert.ok(net.sent.some((s) => s.id === 'g2' && s.msg.t === 'full'));
});

test('unknown and empty messages do not throw', () => {
  const { net } = setup();
  for (const m of [null, {}, { t: 'nope' }]) assert.doesNotThrow(() => net.handlers.onMessage('g3', m));
});

test('views are published every second step while running and once on leaving the running phase', () => {
  const game = fakeGame([{ id: 'host' }, { id: 'g1' }]);
  game.s.phase = 'running';
  game.ticksLeft = 4;
  const hostViews = [];
  const { net, session } = setup({ game, onView: (v, id) => hostViews.push(id) });
  session.step(80); // n = 1, odd: no publish
  assert.equal(hostViews.length, 0);
  session.step(80); // n = 2: publish
  assert.equal(hostViews.length, 1);
  session.step(80); // n = 3: no publish
  assert.equal(hostViews.length, 1);
  session.step(80); // round ends during this tick: publish once
  assert.equal(hostViews.length, 2);
  session.step(80); // no longer running: no publish
  assert.equal(hostViews.length, 2);
  assert.equal(net.dropped, 5);
  assert.equal(net.sent.filter((s) => s.id === 'g1').length, 2);
});

test('a move updates the game without publishing', () => {
  let published = 0;
  const { game, net } = setup({ onView: () => { published++; } });
  net.handlers.onMessage('g1', { t: 'move', x: 1, z: 2 });
  assert.deepEqual(game.calls, [['move', 'g1', { t: 'move', x: 1, z: 2 }]]);
  assert.equal(published, 0);
  assert.equal(net.sent.length, 0);
});
