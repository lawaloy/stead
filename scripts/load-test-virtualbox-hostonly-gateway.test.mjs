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

test('the load test refuses the VirtualBox host-only gateway before opening a connection', () => {
  // Distinct from 192.168.122.1 (libvirt / KVM virbr0 NAT gateway), from
  // 192.168.64.1 (Lima / Colima / macOS vmnet host), from 192.168.65.2
  // (Docker Desktop LinuxKit vpnkit host), from 10.0.75.1 (Docker Desktop
  // Hyper-V NAT host), from 172.17.0.1 (Docker Engine docker0 bridge
  // gateway), from 172.18.0.1 (Compose user-defined bridge gateway), from
  // 10.0.3.2 (Genymotion VirtualBox NAT host alias), and from allowlisted
  // localhost. VirtualBox's default host-only adapter (vboxnet0) is
  // 192.168.56.0/24 and exposes 192.168.56.1 as that network's gateway on
  // the host. Node keeps hostname 192.168.56.1, which is not the exact
  // loopback allowlist; a 192.168.122.0/24 or 192.168.64.0/24-only
  // blocklist that still treated vboxnet0 as local would still miss it. A
  // soak there would hit the VM host gateway, not the API on localhost.
  const url = 'http://192.168.56.1:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
