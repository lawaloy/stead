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

test('the load test refuses IPv6 link-local before opening a connection', () => {
  // Distinct from [::] (unspecified), [::ffff:0.0.0.0] (mapped unspecified),
  // and [::ffff:127.0.0.1] (mapped loopback). [fe80::1] is link-local; Node
  // keeps hostname [fe80::1], which must not match the loopback allowlist.
  const url = 'http://[fe80::1]:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
