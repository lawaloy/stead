import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  downloadArchive,
  extractZip,
  verifyArchive,
} from './archive-utils.mjs';

test('archives whose byte size does not match the lock are rejected even when the hash matches', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'stead archive size '));
  try {
    const file = join(dir, 'sdk.zip');
    const contents = 'sdk-archive-bytes';
    writeFileSync(file, contents);
    const digest = createHash('sha256').update(contents).digest('hex');

    await assert.rejects(
      verifyArchive(file, digest, contents.length + 1),
      /Archive checksum\/size mismatch/,
    );
    await verifyArchive(file, digest, contents.length);
    await verifyArchive(file, digest);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('failed archive downloads never write a local file', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'stead archive download '));
  const originalFetch = globalThis.fetch;
  let attempts = 0;
  globalThis.fetch = async () => {
    attempts++;
    return new Response(null, { status: 503 });
  };
  try {
    const file = join(dir, 'sdk.zip');
    await assert.rejects(
      downloadArchive('https://example.invalid/sdk.zip', file),
      /Archive download failed: HTTP 503/,
    );
    assert.equal(existsSync(file), false);
    assert.equal(attempts, 3);
    assert.deepEqual(readdirSync(dir), []);
  } finally {
    globalThis.fetch = originalFetch;
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a prematurely closed response is downloaded again from byte zero', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'stead interrupted archive '));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const contents = 'complete archive';
  let requests = 0;
  const server = createServer((_request, response) => {
    requests++;
    response.writeHead(200, {
      'Content-Length': contents.length,
      Connection: 'close',
    });
    response.end(requests === 1 ? contents.slice(0, 3) : contents);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const file = join(dir, 'sdk.zip');
  await downloadArchive(
    `http://127.0.0.1:${server.address().port}/sdk.zip`,
    file,
  );
  assert.equal(requests, 2);
  assert.equal(readFileSync(file, 'utf8'), contents);
  assert.deepEqual(readdirSync(dir), ['sdk.zip']);
});

test('a complete transfer with the wrong checksum never replaces the cached artifact', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'stead archive pin '));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'plugin.jar');
  writeFileSync(file, 'original');
  const fetch = t.mock.method(
    globalThis,
    'fetch',
    async () => new Response('changed'),
  );
  await assert.rejects(
    downloadArchive('https://example.invalid/plugin.jar', file, {
      sha256: createHash('sha256').update('original').digest('hex'),
    }),
    /checksum\/size mismatch/,
  );
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(readFileSync(file, 'utf8'), 'original');
  assert.deepEqual(readdirSync(dir), ['plugin.jar']);
});

test('corrupt zip archives fail closed and do not populate the destination', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'stead archive extract '));
  try {
    const archive = join(dir, 'sdk.zip');
    const destination = join(dir, 'extracted');
    writeFileSync(archive, 'not-a-zip-archive');
    await assert.rejects(
      extractZip(archive, destination),
      process.platform === 'win32' ? /tar\.exe failed/ : /unzip failed/,
    );
    assert.equal(
      existsSync(destination) ? readdirSync(destination).length : 0,
      0,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
