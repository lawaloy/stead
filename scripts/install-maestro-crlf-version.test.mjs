import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { installMaestro } from './install-maestro.mjs';
import { TOOLCHAIN } from './toolchain.mjs';
import { writeCommandStub } from './test-fixtures/command-stub.mjs';

const stubMaestro = (directory, version) =>
  writeCommandStub(
    join(directory, 'bin'),
    'maestro',
    'maestro.bat',
    `${version}\r\n`,
  );

test('an existing Maestro install with CRLF --version matching CI is reused without downloading', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'stead maestro crlf pin '));
  const expected = stubMaestro(directory, TOOLCHAIN.MAESTRO_VERSION);
  const originalFetch = globalThis.fetch;
  let fetched = false;
  globalThis.fetch = async () => {
    fetched = true;
    return { ok: false, status: 500 };
  };
  try {
    const executable = await installMaestro({ directory });
    assert.equal(fetched, false);
    assert.equal(executable, expected);
  } finally {
    globalThis.fetch = originalFetch;
    rmSync(directory, { recursive: true, force: true });
  }
});

test('an existing Maestro install with a mismatched CRLF --version is still refused', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'stead maestro crlf mismatch '));
  const executable = stubMaestro(directory, '1.0.0');
  const originalFetch = globalThis.fetch;
  let fetched = false;
  globalThis.fetch = async () => {
    fetched = true;
    return { ok: false, status: 500 };
  };
  try {
    await assert.rejects(
      installMaestro({ directory }),
      new RegExp(
        `Use Maestro ${TOOLCHAIN.MAESTRO_VERSION} to match CI \\(found 1\\.0\\.0\\)`,
      ),
    );
    assert.equal(fetched, false);
    assert.equal(existsSync(executable), true);
  } finally {
    globalThis.fetch = originalFetch;
    rmSync(directory, { recursive: true, force: true });
  }
});
