import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { installMaestro } from './install-maestro.mjs';

test('a failed Maestro download is rejected before extraction or execution', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'stead maestro download '));
  const installation = join(directory, 'installation');
  const originalFetch = globalThis.fetch;
  const requested = [];
  globalThis.fetch = async (url) => {
    requested.push(String(url));
    return new Response(null, { status: 404 });
  };
  try {
    await assert.rejects(
      installMaestro({ directory: installation }),
      /HTTP 404.*maestro\.zip.*attempt 1\/3/,
    );
    assert.equal(requested.length, 1);
    assert.match(requested[0], /\/cli-[\d.]+\/maestro\.zip$/);
    assert.equal(existsSync(installation), false);
  } finally {
    globalThis.fetch = originalFetch;
    rmSync(directory, { recursive: true, force: true });
  }
});
