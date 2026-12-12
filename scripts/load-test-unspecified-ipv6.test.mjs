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

test('the load test refuses the unspecified IPv6 address before opening a connection', () => {
  // Distinct from [::1] (loopback, allowed) and from 0.0.0.0 (IPv4 any).
  // [::] is the unspecified address; Node keeps hostname [::]. Binding the
  // soak there would listen on every interface, not loopback.
  const result = run([
    '--base-url',
    'http://[::]:3000',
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
