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

test('the load test refuses the Android emulator guest address before opening a connection', () => {
  // Distinct from 10.0.2.1 (QEMU slirp guest default gateway/router),
  // from 10.0.2.2 (QEMU / Android emulator host gateway, this repo's
  // androidEmulatorHost), from 10.0.2.3 (QEMU guest DNS), from 10.0.3.2
  // (Genymotion VirtualBox NAT host gateway), and from allowlisted
  // localhost. QEMU user-networking assigns 10.0.2.15 as the emulated
  // device's own address. Node keeps hostname 10.0.2.15, which is not
  // the exact loopback allowlist; a 10.0.2.1/2/3-only or endsWith(".2")
  // / endsWith(".3") blocklist that still treated the guest address as
  // local would still miss it. A soak there would hit the emulator
  // guest, not the API on localhost.
  const url = 'http://10.0.2.15:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
