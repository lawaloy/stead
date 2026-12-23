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

test('the load test refuses ip6-allrouters before opening a connection', () => {
  // Distinct from ip6-allnodes (ff02::1, every IPv6 node), from
  // ip6-localhost / localhost6 (IPv6 loopback aliases), and from
  // allowlisted localhost. Debian and Ubuntu /etc/hosts alias ff02::2 as
  // ip6-allrouters. Node keeps hostname ip6-allrouters, which is not the
  // exact loopback allowlist; a soak there would multicast to every IPv6
  // router, not hit the API on localhost.
  const url = 'http://ip6-allrouters:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
