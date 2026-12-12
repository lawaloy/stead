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

test('the load test refuses localhost.localdomain before opening a connection', () => {
  // Distinct from allowlisted localhost, trailing-dot localhost., and from
  // localhost6 / ip6-localhost (IPv6 loopback aliases). RHEL, CentOS, and
  // Fedora /etc/hosts alias 127.0.0.1 as localhost.localdomain. Node keeps
  // hostname localhost.localdomain, which is not the exact loopback
  // allowlist; a soak there would not hit the API on localhost.
  const url = 'http://localhost.localdomain:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
