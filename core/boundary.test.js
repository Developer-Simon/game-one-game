import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const self = fileURLToPath(import.meta.url);

// All .js and .mjs files under a folder, skipping vendor code
async function sources(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name === 'vendor') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await sources(full));
    else if (/\.m?js$/.test(entry.name)) out.push(full);
  }
  return out;
}

test('core never imports from a game', async () => {
  const offenders = [];
  for (const file of await sources(here)) {
    if (file === self) continue;
    const text = await readFile(file, 'utf8');
    // A quoted relative path that reaches into games/
    if (/['"]\.{1,2}\/[^'"\n]*games\//.test(text)) offenders.push(path.relative(here, file));
  }
  assert.deepEqual(offenders, []);
});

test('core never imports from the character editor', async () => {
  const offenders = [];
  // import/from/import() with a relative path into the character/ folder; URL strings are allowed
  const pattern = /\b(?:from|import)\s*\(?\s*['"]\.{1,2}\/(?:[^'"\n]*\/)?character\/[^'"\n]*['"]/;
  for (const file of await sources(here)) {
    if (file === self) continue;
    const text = await readFile(file, 'utf8');
    if (pattern.test(text)) offenders.push(path.relative(here, file));
  }
  assert.deepEqual(offenders, []);
});
