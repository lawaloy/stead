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

test('the load test refuses broadcasthost before opening a connection', () => {
  // Distinct from allowlisted localhost, from ip6-allnodes (IPv6 all-nodes
  // multicast), and from 192.168.0.1 (link-local/private). macOS /etc/hosts
  // aliases 255.255.255.255 as broadcasthost. Node keeps hostname
  // broadcasthost, which is not the exact loopback allowlist; a soak there
  // would send to the limited broadcast address, not hit the API on localhost.
  const url = 'http://broadcasthost:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
