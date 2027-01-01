import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hostSession, joinSession } from './session.js';
import { createLooks } from './looks.js';
import { cleanLook } from './look.js';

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

const setup = ({ game = fakeGame(), onView = () => {}, looks = createLooks(), look = null } = {}) => {
  const net = fakeNet();
  const session = hostSession({ game, open: (h) => { net.handlers = h; return net; }, onView, looks, look });
  return { game, net, session, looks };
};

// joinSession sends one argument: the message
const joinSetup = ({ looks = createLooks() } = {}) => {
  const net = fakeNet();
  net.send = (msg) => net.sent.push({ msg });
  const session = joinSession({ open: (h) => { net.handlers = h; return net; }, onView: () => {}, looks });
  return { net, session, looks };
};

test('a guest who joins receives a view with its own id', () => {
  const views = [];
  const { game, net } = setup({ onView: (v, id) => views.push([v, id]) });
  net.handlers.onMessage('g1', { t: 'join', name: 'Anna' });
  assert.deepEqual(game.calls, [['join', 'g1', 'Anna']]);
  assert.deepEqual(net.sent, [{ id: 'g1', msg: { t: 'view', v: { phase: 'lobby' }, id: 'g1' } }]);
  assert.equal(views.length, 0);
});

test('a join with a profile hands it to game.join as third argument', () => {
  const game = fakeGame(), seen = [];
  game.join = (id, name, profile) => { seen.push([id, name, profile]); return true; };
  const { net } = setup({ game });
  net.handlers.onMessage('g4', { t: 'join', name: 'Cora', profile: { level: 3, seen: [] } });
  assert.deepEqual(seen, [['g4', 'Cora', { level: 3, seen: [] }]]);
});

test('a guest sends its profile with the join', () => {
  const { net, session } = joinSetup();
  session.join('Dora', null, { level: 2, seen: ['clip'] });
  assert.deepEqual(net.sent, [{ msg: { t: 'join', name: 'Dora', profile: { level: 2, seen: ['clip'] } } }]);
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

test('a look goes out once, before the view', () => {
  const game = fakeGame([{ id: 'host' }, { id: 'g1' }]);
  const { net } = setup({ game, look: cleanLook({ style: 'bun' }) });
  net.handlers.onMessage('g2', { t: 'join', name: 'Anna', look: { style: 'mohawk', evil: 1 } });
  const to = (id) => net.sent.filter((s) => s.id === id).map((s) => s.msg);
  assert.deepEqual(to('g2').map((m) => m.t), ['looks', 'view']);
  assert.deepEqual(Object.keys(to('g2')[0].looks).sort(), ['g2', 'host']);
  assert.deepEqual(to('g1').map((m) => m.t), ['looks', 'view']);
  assert.deepEqual(to('g1')[0].looks, { g2: cleanLook({ style: 'mohawk' }) });
  net.handlers.onMessage('g2', { t: 'act', what: 'emote', value: 0 });
  assert.equal(net.sent.filter((s) => s.msg.t === 'looks').length, 2);
});

test('a guest without a look (or an old version) causes no looks message', () => {
  const { net } = setup({ game: fakeGame([{ id: 'host' }, { id: 'g1' }]) });
  net.handlers.onMessage('g2', { t: 'join', name: 'Anna' });
  assert.equal(net.sent.some((s) => s.msg.t === 'looks'), false);
  assert.ok(net.sent.some((s) => s.id === 'g2' && s.msg.t === 'view'));
});

test('a refused or repeated join changes no look', () => {
  const game = fakeGame([{ id: 'host' }]);
  const { net, looks } = setup({ game });
  net.handlers.onMessage('g2', { t: 'join', name: 'Bert', look: { style: 'mohawk' } });
  const after = looks.all();
  assert.deepEqual(after.g2, cleanLook({ style: 'mohawk' }));

  game.join = () => false; // the id is taken now
  net.sent.length = 0;
  net.handlers.onMessage('g2', { t: 'join', name: 'Bert', look: { style: 'bun' } });
  assert.deepEqual(looks.all(), after);
  assert.ok(net.sent.some((s) => s.id === 'g2' && s.msg.t === 'full'));
  assert.equal(net.sent.some((s) => s.msg.t === 'looks'), false);
});

test('a guest who leaves is forgotten', () => {
  const { net, looks } = setup();
  net.handlers.onMessage('g2', { t: 'join', name: 'Anna', look: { style: 'bun' } });
  assert.ok('g2' in looks.all());
  net.handlers.onLeave('g2');
  assert.equal('g2' in looks.all(), false);
});

test('a guest takes over looks and forgets players who are gone', () => {
  const { net, looks } = joinSetup();
  net.handlers.onMessage({ t: 'looks', looks: { host: cleanLook({ style: 'bun' }), g1: cleanLook({ style: 'mohawk' }) } });
  assert.deepEqual(Object.keys(looks.all()).sort(), ['g1', 'host']);
  net.handlers.onMessage({ t: 'view', v: { players: [{ id: 'host' }] }, id: 'g2' });
  assert.deepEqual(Object.keys(looks.all()), ['host']);
});

test('losing the host clears all looks', () => {
  const { net, looks } = joinSetup();
  net.handlers.onMessage({ t: 'looks', looks: { host: cleanLook({ style: 'bun' }) } });
  net.handlers.onLeave();
  assert.deepEqual(looks.all(), {});
});

test('join sends the own look only if there is one', () => {
  const { net, session } = joinSetup();
  session.join('A', cleanLook({ style: 'bun' }));
  assert.deepEqual(net.sent[0].msg, { t: 'join', name: 'A', look: cleanLook({ style: 'bun' }) });
  session.join('A', null);
  assert.deepEqual(net.sent[1].msg, { t: 'join', name: 'A' });
  assert.equal('look' in net.sent[1].msg, false);
});
