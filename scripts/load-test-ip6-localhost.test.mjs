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

test('the load test refuses ip6-localhost before opening a connection', () => {
  // Distinct from allowlisted localhost and from localhost. (trailing-dot
  // FQDN). Debian and Ubuntu /etc/hosts aliases ::1 as ip6-localhost.
  // Node keeps hostname ip6-localhost, which is not the exact loopback
  // allowlist; a soak there would not hit the API on localhost.
  const url = 'http://ip6-localhost:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
