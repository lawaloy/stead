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

test('the load test refuses ip6-allnodes before opening a connection', () => {
  // Distinct from allowlisted localhost, from ip6-localhost / localhost6
  // (IPv6 loopback aliases), and from localhost.localdomain. Debian and
  // Ubuntu /etc/hosts alias ff02::1 as ip6-allnodes. Node keeps hostname
  // ip6-allnodes, which is not the exact loopback allowlist; a soak there
  // would multicast to every IPv6 node, not hit the API on localhost.
  const url = 'http://ip6-allnodes:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
