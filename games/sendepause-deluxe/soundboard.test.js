import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARD, matchFiles } from '../../core/soundboard/board.js';
import { createGame } from './rules.js';

const ids = (files) => [...matchFiles(files).found.keys()];

test('Dateien finden ihren Knopf über den Namen, auch nach dem Umweg über Discord', () => {
  assert.deepEqual(ids([{ name: 'stop-it.mp3' }, { name: 'Stop_It (1).mp3' }, { name: 'du_dumme_sau.MP3' }, { name: '180.mp3' }]), ['stop-it', 'du-dumme-sau', '180']);
});

test('umbenannte Dateien nur dann über die Länge, wenn sie eindeutig ist', () => {
  assert.deepEqual(ids([{ name: 'irgendwas.mp3', seconds: 9.25 }]), ['brennende-schiffe']);
  const two = matchFiles([{ name: 'x.mp3', seconds: 4.18 }]); // Bauer Hermann und Uwe sind gleich lang
  assert.equal(two.found.size, 0);
  assert.equal(two.unmatched.length, 1);
});

test('jeder Knopf hat eine eigene Kennung', () => assert.equal(new Set(BOARD.map((b) => b.id)).size, BOARD.length));

test('Soundboard: alle erfahren davon, mit Abklingzeit, und dem Chef gefällt es nicht', () => {
  let time = 0;
  const g = createGame(Math.random, { events: false, now: () => time });
  g.join('a', 'A');
  g.act('a', 'board', 'stop-it'); g.act('a', 'board', 'man'); g.act('a', 'board', 'gibt-es-nicht'); g.act('a', 'board', 7);
  assert.deepEqual(g.s.social.map((e) => [e.type, e.sound]), [['board', 'stop-it']]);
  g.start(); time = 2000; g.act('a', 'board', 'man');
  assert.equal(g.s.social.at(-1).sound, 'man');
});
