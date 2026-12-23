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

test('the load test refuses the unspecified IPv4 address before opening a connection', () => {
  // Distinct from [::] (IPv6 unspecified, already refused), from 127.0.0.1
  // (loopback, allowed), and from 0.0.0.0.0 (a four-label hostname). 0.0.0.0
  // is IPv4 INADDR_ANY; Node keeps hostname 0.0.0.0, which is not the exact
  // loopback allowlist. Binding the soak there would listen on every
  // interface, not loopback. An equals("[::]") or startsWith("127.")
  // blocklist would still miss it. A soak there is not the local API just
  // because some stacks treat 0.0.0.0 as "this host".
  const url = 'http://0.0.0.0:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
