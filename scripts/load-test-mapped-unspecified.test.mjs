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

test('the load test refuses the IPv4-mapped unspecified address before opening a connection', () => {
  // Distinct from [::] (unspecified IPv6), 0.0.0.0 (IPv4 any), and
  // [::ffff:127.0.0.1] (mapped loopback). Node canonicalizes
  // [::ffff:0.0.0.0] to [::ffff:0:0], which must not match the loopback
  // allowlist. Binding the soak there would listen on every interface.
  const result = run([
    '--base-url',
    'http://[::ffff:0.0.0.0]:3000',
    '--users',
    '1',
    '--duration',
    '1',
  ]);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
