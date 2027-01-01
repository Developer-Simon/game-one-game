import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

// Asks the OS for a free port, then gives it back
const freePort = () => new Promise((resolve, reject) => {
  const probe = net.createServer();
  probe.once('error', reject);
  probe.listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => resolve(port)); });
});

test('the lab serves core', async () => {
  const PORT = await freePort();
  const child = spawn(process.execPath, [path.join(here, 'server.mjs')], { env: { ...process.env, PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    await new Promise((resolve, reject) => {
      let out = '';
      child.stdout.on('data', (d) => { out += d; if (out.includes('Klanglabor')) resolve(); });
      child.stderr.on('data', (d) => { out += d; });
      child.once('exit', (code) => reject(new Error(`server exited with ${code}: ${out}`)));
    });
    const ok = await fetch(`http://127.0.0.1:${PORT}/core/loading.js`);
    assert.equal(ok.status, 200);
    await ok.text();
    const escaped = await fetch(`http://127.0.0.1:${PORT}/core/%2e%2e%2fpackage.json`);
    assert.notEqual(escaped.status, 200);
    await escaped.text();
  } finally {
    child.kill();
  }
});
