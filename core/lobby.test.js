import { test } from 'node:test';
import assert from 'node:assert/strict';
import { editorLink, groupSpot } from './lobby.js';

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test('the group stands in rows of four, centred on the origin', () => {
  const origin = { x: 0, z: 0 };
  const one = [{ id: 1 }];
  const spot = groupSpot(one, one[0], origin);
  close(spot.x, 0); close(spot.z, 0);

  const five = [1, 2, 3, 4, 5].map((id) => ({ id }));
  close(groupSpot(five, five[0], origin).x, 1.425);
  close(groupSpot(five, five[0], origin).z, 0);
  close(groupSpot(five, five[3], origin).x, -1.425);
  const last = groupSpot(five, five[4], origin);
  close(last.x, 0.4);
  close(last.z, 1.1);
});

const fakeLink = () => ({ href: '', on: {}, addEventListener(type, fn) { this.on[type] = fn; }, fire(type) { this.on[type](); } });
const fakeStorage = () => ({ items: {}, setItem(key, value) { this.items[key] = value; } });

test('the editor link carries the room and keeps the typed name', () => {
  const location = { pathname: '/games/nightclub/', search: '?debug', hash: '#abc' };
  const link = fakeLink(), storage = fakeStorage();
  editorLink(link, { value: ' Jule ' }, { location, storage });
  assert.equal(link.href, '../../character/?back=%2Fgames%2Fnightclub%2F%3Fdebug%23abc');

  link.fire('click');
  assert.equal(storage.items.name, 'Jule');

  const blank = fakeStorage();
  editorLink(fakeLink(), { value: '  ' }, { location, storage: blank });
  blank.items.name === undefined || assert.fail('blank name was stored');

  const aux = fakeLink(), auxStorage = fakeStorage();
  editorLink(aux, { value: 'Ole' }, { location, storage: auxStorage });
  aux.fire('auxclick');
  assert.equal(auxStorage.items.name, 'Ole');

  const broken = { setItem() { throw new Error('storage is blocked'); } };
  const stuck = fakeLink();
  editorLink(stuck, { value: 'Jule' }, { location, storage: broken });
  assert.doesNotThrow(() => stuck.fire('click'));
});
