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

test('the load test refuses the Docker Desktop Linux VM gateway before opening a connection', () => {
  // Distinct from 192.168.65.2 (Docker Desktop LinuxKit vpnkit host),
  // from host.docker.internal (Docker Desktop / android-container host
  // hostname), from 172.17.0.1 (Docker Engine docker0 bridge gateway),
  // from 10.0.75.1 (Docker Desktop Hyper-V host), and from allowlisted
  // localhost. Some Docker Desktop LinuxKit builds expose 192.168.65.1
  // as the VM's default gateway on 192.168.65.0/24, while vpnkit's
  // host-side address is .2. Node keeps hostname 192.168.65.1, which
  // is not the exact loopback allowlist; a 192.168.65.2-only blocklist
  // that still treated the VM gateway as local would still miss it. A
  // soak there would hit the Desktop Linux VM, not the API on localhost.
  const url = 'http://192.168.65.1:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
