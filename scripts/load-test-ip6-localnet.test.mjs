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

test('the load test refuses ip6-localnet before opening a connection', () => {
  // Distinct from allowlisted localhost / [::1], from ip6-localhost
  // (Debian ::1 alias), from ip6-allnodes (ff02::1), and from
  // ip6-allrouters (ff02::2). Debian and Ubuntu /etc/hosts alias fe00::0
  // as ip6-localnet. Node keeps hostname ip6-localnet, which is not the
  // exact loopback allowlist; a soak there would hit the site-local
  // prefix, not the API on localhost.
  const url = 'http://ip6-localnet:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
