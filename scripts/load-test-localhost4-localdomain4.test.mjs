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

test('the load test refuses localhost4.localdomain4 before opening a connection', () => {
  // Distinct from allowlisted localhost, from localhost4 (RHEL IPv4
  // loopback alias without the NIS suffix), from localhost4.localdomain
  // (IPv4 label without the trailing 4), from localhost.localdomain
  // (RHEL FQDN without the IPv4-only label), and from
  // localhost6.localdomain6 (RHEL IPv6 NIS alias). RHEL, CentOS, and
  // Fedora /etc/hosts alias 127.0.0.1 as localhost4.localdomain4. Node
  // keeps hostname localhost4.localdomain4, which is not the exact
  // loopback allowlist; a soak there would not hit the API on localhost.
  // A startsWith("localhost") allowlist would incorrectly accept it.
  const url = 'http://localhost4.localdomain4:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
