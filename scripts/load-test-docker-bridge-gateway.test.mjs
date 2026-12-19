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

test('the load test refuses the Docker bridge gateway before opening a connection', () => {
  // Distinct from host.docker.internal (Docker Desktop / android-container
  // host hostname), from 10.0.2.2 (QEMU / Android emulator host gateway),
  // from 10.0.2.1 (QEMU slirp guest default gateway), from 10.0.3.2
  // (Genymotion host), and from allowlisted localhost. Docker Engine's
  // default bridge assigns 172.17.0.1 as the docker0 gateway on the
  // host. Node keeps hostname 172.17.0.1, which is not the exact
  // loopback allowlist; a host.docker.internal-only or 10.0.2.0/24-only
  // blocklist that still treated the Linux bridge as local would still
  // miss it. A soak there would hit docker0, not the API on localhost.
  const url = 'http://172.17.0.1:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
