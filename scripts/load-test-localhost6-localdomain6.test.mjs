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

test('the load test refuses localhost6.localdomain6 before opening a connection', () => {
  // Distinct from allowlisted localhost, from localhost6 (RHEL IPv6
  // loopback alias without the NIS suffix), from localhost.localdomain
  // (RHEL FQDN without the IPv6-only label), and from localhost4.localdomain
  // (RHEL IPv4 NIS alias). RHEL, CentOS, and Fedora /etc/hosts alias ::1 as
  // localhost6.localdomain6. Node keeps hostname localhost6.localdomain6,
  // which is not the exact loopback allowlist; a soak there would not hit
  // the API on localhost. A startsWith("localhost") allowlist would
  // incorrectly accept it.
  const url = 'http://localhost6.localdomain6:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
