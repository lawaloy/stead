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

test('the load test refuses the Genymotion host gateway before opening a connection', () => {
  // Distinct from 10.0.2.2 (QEMU user-networking / Android emulator
  // host gateway, this repo's androidEmulatorHost), from 10.0.2.3
  // (Android emulator DNS), from host.docker.internal (Docker Desktop
  // / android-container host gateway), and from allowlisted localhost.
  // Genymotion's VirtualBox NAT uses 10.0.3.2 as the special alias to
  // the host machine. Node keeps hostname 10.0.3.2, which is not the
  // exact loopback allowlist; a 10.0.2.2-only or startsWith("10.0.2.")
  // blocklist that still treated other emulator gateways as local
  // would still miss it. A soak there would hit the Genymotion host,
  // not the API on localhost.
  const url = 'http://10.0.3.2:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
