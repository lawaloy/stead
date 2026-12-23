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

test('the load test refuses other 127/8 addresses before opening a connection', () => {
  // Distinct from 127.0.0.1 (allowlisted loopback) and from 0.0.0.0
  // (unspecified). 127.0.0.2 is in 127.0.0.0/8, so a CIDR allowlist would
  // treat it as local, but Node keeps hostname 127.0.0.2 and the soak is
  // exact-match only. A process there is not the API on 127.0.0.1.
  const url = 'http://127.0.0.2:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
