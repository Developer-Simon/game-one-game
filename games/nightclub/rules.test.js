import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClub } from './rules.js';

const open = () => {
  const club = createClub();
  club.join('host', 'Ada');
  club.start();
  return club;
};

test('the club opens with one player', () => {
  const club = open();
  assert.equal(club.view().phase, 'running');
  assert.equal(club.view().players.length, 1);
});

test('people can join while it is open', () => {
  const club = open();
  assert.equal(club.join('g1', 'Bo'), true);
  assert.equal(club.view().players.length, 2);
  club.leave('g1');
  assert.equal(club.view().players.length, 1);
});

test('emotes and high five reach s.social', () => {
  const club = open();
  club.join('g1', 'Bo');
  club.move('g1', { x: club.s.players[0].x + 1, z: club.s.players[0].z, yaw: 0 });
  club.act('host', 'emote', 0);
  club.act('host', 'five', 'g1');
  club.act('g1', 'five', 'host');
  assert.deepEqual(club.s.social.map((e) => e.type), ['wave', 'offer', 'five']);
});

test('unknown actions do not throw', () => {
  const club = open();
  club.act('host', 'dance with the bear', 3);
  club.act('nobody', 'emote', 0);
  club.act('host', 'emote', 99);
  club.move('nobody', null);
  assert.deepEqual(club.s.social, []);
});

test('no game state contains a look', () => {
  const club = open();
  club.join('g1', 'Bo');
  assert.equal(JSON.stringify(club.view()).includes('"look"'), false);
});
