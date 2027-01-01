// Checks that the static references in the repo point at files that exist.
// Covers ES module imports, dynamic imports, new URL(…, import.meta.url),
// HTML src/href attributes and import maps, plus two repo-wide invariants.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SCAN_ROOTS = ['games', 'core', 'character'];
const SKIP_DIRS = new Set(['vendor', 'node_modules', 'lokal']);
const GERMAN_SEGMENTS = new Set(['spiele', 'bilder', 'klanglabor', 'tonwerkstatt', 'stimmen']);

// Recursively collect .js, .mjs and .html files below a directory.
function collectFiles(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (!SKIP_DIRS.has(entry)) collectFiles(full, out);
    } else if (/\.(m?js|html)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

// Relative paths in a JS file: ./ or ../ specifiers in static, re-export and
// dynamic imports, plus plain quoted first arguments of new URL(…, import.meta.url).
function jsReferences(source) {
  const refs = [];
  const patterns = [
    /\b(?:import|export)\b[^'"`;]*?\bfrom\s*['"]([^'"\n]+)['"]/g, // import … from, export … from
    /\bimport\s*['"]([^'"\n]+)['"]/g, // side-effect import
    /\bimport\s*\(\s*['"]([^'"\n]+)['"]\s*\)/g, // dynamic import()
  ];
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) {
      if (/^\.\.?\//.test(match[1])) refs.push(match[1]);
    }
  }
  for (const match of source.matchAll(/new\s+URL\(\s*(['"])([^'"\n]+)\1\s*,\s*import\.meta\.url/g)) {
    refs.push(match[2]);
  }
  return refs;
}

// Local references in an HTML file: src and href attributes, and import map values.
function htmlReferences(source) {
  const refs = [];
  for (const match of source.matchAll(/\b(?:src|href)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    refs.push(match[1] ?? match[2]);
  }
  for (const match of source.matchAll(/<script[^>]*type\s*=\s*["']importmap["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    const map = JSON.parse(match[1]);
    const collectStrings = (node) => {
      if (typeof node === 'string') refs.push(node);
      else if (node && typeof node === 'object') Object.values(node).forEach(collectStrings);
    };
    collectStrings(map);
  }
  return refs.filter((ref) => !/^(https?:|data:|\/\/|#|\?)/i.test(ref));
}

test('every relative reference resolves', () => {
  const files = [join(ROOT, 'index.html')];
  for (const dir of SCAN_ROOTS) collectFiles(join(ROOT, dir), files);

  const misses = [];
  for (const file of files) {
    const source = readFileSync(file, 'utf8');
    const refs = file.endsWith('.html') ? htmlReferences(source) : jsReferences(source);
    for (const ref of refs) {
      const target = ref.split(/[?#]/)[0];
      if (target === '') continue;
      // Root-relative paths (/x) are resolved against the repository root.
      const base = target.startsWith('/') ? ROOT : dirname(file);
      const resolved = resolve(base, target.replace(/^\//, ''));
      if (!existsSync(resolved)) {
        misses.push(`${relative(ROOT, file).split(sep).join('/')} -> ${ref}`);
      }
    }
  }
  assert.equal(misses.length, 0, `unresolved references:\n${misses.join('\n')}`);
});

test('old invite links reach the classic game', () => {
  const index = readFileSync(join(ROOT, 'index.html'), 'utf8');
  assert.ok(
    index.includes("location.replace('games/sendepause/' + location.hash)"),
    'index.html must forward old invite links to games/sendepause/',
  );
});

test('no German path segment is left', () => {
  const tracked = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' })
    .split('\n')
    .filter(Boolean);
  const offenders = tracked.filter((path) =>
    path.split('/').some((segment) => GERMAN_SEGMENTS.has(segment)),
  );
  assert.deepEqual(offenders, []);
});
