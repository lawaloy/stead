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

test('the load test refuses the Android emulator second DNS alias before opening a connection', () => {
  // Distinct from 10.0.2.1 (QEMU user-networking gateway/router), from
  // 10.0.2.2 (QEMU / Android emulator host gateway), from 10.0.2.3
  // (first guest DNS), from 10.0.2.15 (emulated device address), and
  // from allowlisted localhost. QEMU user-networking assigns 10.0.2.4
  // as the optional second DNS server that still forwards to the host
  // resolver. Node keeps hostname 10.0.2.4, which is not the exact
  // loopback allowlist; a 10.0.2.1/2/3-only blocklist that still
  // treated other emulator aliases as local would still miss it. A soak
  // there would hit the emulator DNS, not the API on localhost.
  const url = 'http://10.0.2.4:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
