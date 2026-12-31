import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'vendor' ? [] : sourceFiles(path);
    return entry.name.endsWith('.js') && !entry.name.endsWith('.test.js') ? [path] : [];
  });
}

test('saved settings keep their names', () => {
  const text = sourceFiles(root).map((file) => readFileSync(file, 'utf8')).join('\n');
  assert.ok(text.includes("indexedDB.open('sendepause', 1)"), 'core/ must keep the sound database');
  for (const key of ['volume', 'music', 'memes']) {
    assert.ok(text.includes(`'${key}'`), `core/ must still store the setting '${key}'`);
  }
});
