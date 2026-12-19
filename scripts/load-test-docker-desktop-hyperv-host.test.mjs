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

test('the load test refuses the Docker Desktop Hyper-V host before opening a connection', () => {
  // Distinct from host.docker.internal (Docker Desktop / android-container
  // host hostname), from 192.168.65.2 (Docker Desktop LinuxKit vpnkit
  // host), from 172.17.0.1 (Docker Engine docker0 bridge gateway), from
  // 10.0.2.2 (QEMU / Android emulator host gateway), and from
  // allowlisted localhost. Docker Desktop for Windows Hyper-V NAT
  // exposes the Windows host at 10.0.75.1. Node keeps hostname
  // 10.0.75.1, which is not the exact loopback allowlist; a
  // 192.168.65.0/24-only or 172.17.0.0/16-only blocklist that still
  // treated 10.0.75.0/24 as local would still miss it. A soak there
  // would hit the Hyper-V host, not the API on localhost.
  const url = 'http://10.0.75.1:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
