import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./load-test.mjs', import.meta.url));

const run = (args) =>
  spawnSync(process.execPath, [script, ...args], {
    encoding: 'utf8',
    timeout: 5_000,
  });

test('the load test refuses IPv4-compatible loopback before opening a connection', () => {
  // Distinct from [::1] (loopback, allowed), [::ffff:127.0.0.1] (IPv4-mapped
  // loopback), and [::] (unspecified). [::127.0.0.1] is the deprecated
  // IPv4-compatible encoding of 127.0.0.1. Node canonicalizes the hostname to
  // [::7f00:1], which must not match the loopback allowlist. A soak there is
  // not the local API just because the last 32 bits are 127.0.0.1.
  const url = 'http://[::127.0.0.1]:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
