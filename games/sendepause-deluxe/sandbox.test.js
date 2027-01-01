import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from './rules.js';
import * as sandbox from './sandbox.js';
import { rng } from './testcrew.js';
import { EMOTES } from '../../core/gestures/emotes.js';

const THUMBS = EMOTES.findIndex((e) => e.id === 'thumbs');
// Wie der Testraum in main.js: erst die Kollegen, dann der Takt
const room = (id) => {
  const game = createGame(rng(2), { events: false, standins: true });
  game.join(sandbox.ME, 'Ich');
  for (const mate of sandbox.MATES.slice(0, 3)) game.join(mate, mate);
  game.setDifficulty('normal');
  sandbox.launch(game, sandbox.SCENES.find((x) => x.id === id));
  const run = (ms) => { for (let t = 0; t < ms; t += 100) { sandbox.help(game, sandbox.ME); game.tick(100); } };
  run(500);
  return { game, run };
};

test('Probe im Testraum: Die Kollegen stimmen nicht von allein ab, und der Moderator steht in der Studio', () => {
  const { game, run } = room('probe:shopping');
  assert.equal(game.s.pre.probe.id, 'shopping');
  assert.ok(game.s.host.x < 8, 'der Moderator steht noch vor der Tür (x = 15.6)');
  for (let i = 0; i < 30; i++) { run(100); assert.deepEqual(game.s.pre.probe.votes, []); }
});

test('Probe im Testraum: Zeigt man Daumen hoch, ziehen die Kollegen mit', () => {
  const { game, run } = room('probe:shopping');
  game.act(sandbox.ME, 'emote', THUMBS);
  run(200);
  assert.notEqual(game.s.pre?.probe?.step, 'intro');
  assert.ok(!game.s.pre?.probe || game.s.pre.probe.step === 'dark');
});
