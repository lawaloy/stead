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

test('the load test refuses ip6-loopback before opening a connection', () => {
  // Distinct from allowlisted localhost / [::1], from ip6-localhost (the
  // other Debian ::1 alias), from ip6-localnet (fe00::0), and from
  // localhost6. Debian and Ubuntu /etc/hosts alias ::1 as both
  // ip6-localhost and ip6-loopback. Node keeps hostname ip6-loopback,
  // which is not the exact loopback allowlist; adding only ip6-localhost
  // would still miss this alias. A soak there would not hit the API on
  // localhost.
  const url = 'http://ip6-loopback:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
