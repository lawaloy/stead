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

test('the load test refuses the Podman machine gvproxy gateway before opening a connection', () => {
  // Distinct from host.podman.internal (Podman hostname alias), from
  // host.containers.internal (Podman/Buildah/CRI-O documented host
  // gateway hostname), from 192.168.122.1 (libvirt / KVM virbr0 NAT
  // gateway), from 192.168.99.1 (Docker Toolbox / docker-machine
  // host-only gateway), from 192.168.56.1 (VirtualBox default vboxnet0
  // host-only gateway), and from allowlisted localhost. Podman machine
  // (gvproxy) defaults to 192.168.127.0/24 and exposes 192.168.127.1 as
  // that network's host gateway. Node keeps hostname 192.168.127.1,
  // which is not the exact loopback allowlist; a host.podman.internal
  // or 192.168.122.0/24-only blocklist that still treated the gvproxy
  // adapter as local would still miss it. A soak there would hit the
  // Podman machine host, not the API on localhost.
  const url = 'http://192.168.127.1:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
