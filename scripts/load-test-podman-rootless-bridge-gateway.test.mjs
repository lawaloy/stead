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

test('the load test refuses the rootless Podman default bridge gateway before opening a connection', () => {
  // Distinct from 10.88.0.1 (rootful Podman CNI/netavark default
  // bridge gateway), from 192.168.127.1 (Podman machine gvproxy host
  // gateway), from host.podman.internal (Podman hostname alias), from
  // host.containers.internal (Podman/Buildah/CRI-O documented host
  // gateway hostname), from 172.17.0.1 (Docker Engine docker0 bridge
  // gateway), and from allowlisted localhost. Rootless Podman on Linux
  // defaults to 10.89.0.0/24 (netavark `podman` user network) and
  // exposes 10.89.0.1 as that network's gateway. Node keeps hostname
  // 10.89.0.1, which is not the exact loopback allowlist; a
  // 10.88.0.0/16-only or gvproxy-`.1`-only blocklist that still treated
  // the rootless Podman gateway as local would still miss it. A soak
  // there would hit the rootless Podman bridge, not the API on
  // localhost.
  const url = 'http://10.89.0.1:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
