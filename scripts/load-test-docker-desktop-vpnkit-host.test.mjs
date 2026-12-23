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

test('the load test refuses the Docker Desktop vpnkit host before opening a connection', () => {
  // Distinct from host.docker.internal (Docker Desktop / android-container
  // host hostname), from 172.17.0.1 (Docker Engine docker0 bridge
  // gateway), from 10.0.2.2 (QEMU / Android emulator host gateway), from
  // 192.168.65.1 (Docker Desktop Linux VM gateway in some builds), and
  // from allowlisted localhost. Docker Desktop's LinuxKit VM reaches the
  // host through vpnkit at 192.168.65.2 on 192.168.65.0/24. Node keeps
  // hostname 192.168.65.2, which is not the exact loopback allowlist; a
  // host.docker.internal-only or 172.17.0.0/16-only blocklist that still
  // treated the Desktop VM CIDR as local would still miss it. A soak
  // there would hit vpnkit, not the API on localhost.
  const url = 'http://192.168.65.2:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
