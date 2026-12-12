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

test('the load test refuses localhost4 before opening a connection', () => {
  // Distinct from allowlisted localhost, from localhost6 (RHEL IPv6
  // loopback alias), from localhost.localdomain (NIS/Debian FQDN), and from
  // ip6-localhost (Debian ::1 alias). RHEL, CentOS, and Fedora /etc/hosts
  // alias 127.0.0.1 as localhost4. Node keeps hostname localhost4, which is
  // not the exact loopback allowlist; a soak there would not hit the API on
  // localhost.
  const url = 'http://localhost4:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
