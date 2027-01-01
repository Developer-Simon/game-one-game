import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditor } from './state.js';
import { cleanLook, lookFor, FEATURES } from '../core/look.js';

// An editor with recorded save and clear calls. saveOk makes save report failure.
function setup(saved = null, { saveOk = true } = {}) {
  const calls = { save: [], clear: 0 };
  const rolled = lookFor('Jule', '#36c5f0');
  const editor = createEditor({
    saved,
    rolled,
    save(look) { calls.save.push(look); return saveOk; },
    clear() { calls.clear++; return true; },
  });
  return { editor, calls, rolled };
}

test('nothing is saved until the first change', () => {
  const { editor, calls } = setup();
  assert.equal(editor.own, false);
  assert.equal(calls.save.length, 0);
  editor.choose('eyes', 'violet');
  assert.equal(editor.own, true);
  assert.equal(calls.save.length, 1);
  assert.equal(calls.save[0].eyes, 'violet');
});

test('undo after random returns to the state before', () => {
  const { editor, calls, rolled } = setup();
  editor.random();
  editor.undo();
  assert.deepEqual(editor.look, rolled);
  assert.equal(editor.own, false);
  assert.equal(calls.clear, 1);
  assert.equal(editor.canUndo, false);
});

test('a change after random ends undo', () => {
  const { editor } = setup();
  editor.random();
  assert.equal(editor.canUndo, true);
  editor.choose('eyes', 'blue');
  assert.equal(editor.canUndo, false);
});

test('random stays inside the catalogue', () => {
  const { editor } = setup();
  for (let i = 0; i < 200; i++) {
    editor.random();
    assert.deepEqual(cleanLook(editor.look), editor.look);
  }
});

test('random can pick the last option of every feature', () => {
  const { editor } = setup();
  editor.random(() => 0.999999);
  for (const f of FEATURES) assert.equal(editor.look[f.id], f.options.at(-1).id, f.id);
});

test('taking the jacket off drops the tie', () => {
  const { editor } = setup();
  editor.choose('top', 'jacket');
  editor.choose('tie', 'red');
  assert.equal(editor.look.tie, 'red');
  editor.choose('top', 'plain');
  editor.choose('top', 'jacket');
  assert.equal(editor.look.tie, 'none');
});

test('remove returns to the rolled look', () => {
  const { editor, calls, rolled } = setup();
  editor.choose('eyes', 'violet');
  editor.remove();
  assert.equal(editor.own, false);
  assert.deepEqual(editor.look, rolled);
  assert.equal(calls.clear, 1);
});

test('a failed save is reported and the look still changes', () => {
  const { editor } = setup(null, { saveOk: false });
  const before = editor.look.eyes;
  editor.choose('eyes', 'violet');
  assert.equal(editor.failed, true);
  assert.notEqual(editor.look.eyes, before);
  assert.equal(editor.look.eyes, 'violet');
});

test('an unknown option changes nothing', () => {
  const { editor, calls } = setup();
  editor.choose('eyes', 'x');
  editor.choose('nose', 'long');
  assert.equal(calls.save.length, 0);
  assert.equal(editor.own, false);
});

test('a saved look starts the editor as own', () => {
  const saved = lookFor('Simon', '#ff5a7a');
  const { editor } = setup(saved);
  assert.equal(editor.own, true);
  assert.deepEqual(editor.look, saved);
});

test('replace takes the loaded look and ends undo', () => {
  const { editor, calls } = setup();
  editor.random();
  const loaded = { ...lookFor('Ann', '#ffd23f'), eyes: 'amber' };
  editor.replace(loaded);
  assert.deepEqual(editor.look, loaded);
  assert.equal(editor.own, true);
  assert.equal(editor.canUndo, false);
  assert.equal(calls.save.at(-1).eyes, 'amber');
});
