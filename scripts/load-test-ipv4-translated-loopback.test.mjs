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

test('the load test refuses IPv4-translated loopback before opening a connection', () => {
  // Distinct from [::ffff:127.0.0.1] (IPv4-mapped loopback, which Node
  // canonicalizes to [::ffff:7f00:1]), from [::127.0.0.1] (deprecated
  // IPv4-compatible loopback, [::7f00:1]), and from [::1] (loopback,
  // allowed). [::ffff:0:127.0.0.1] is the SIIT IPv4-translated encoding
  // of 127.0.0.1 (RFC 2765). Node canonicalizes the hostname to
  // [::ffff:0:7f00:1], which must not match the loopback allowlist. A
  // soak there is not the local API just because the last 32 bits are
  // 127.0.0.1. Blocking only the mapped form would still miss it.
  const url = 'http://[::ffff:0:127.0.0.1]:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
