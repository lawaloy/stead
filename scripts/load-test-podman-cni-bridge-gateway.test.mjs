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

test('the load test refuses the Podman CNI default bridge gateway before opening a connection', () => {
  // Distinct from 192.168.127.1 (Podman machine gvproxy host gateway),
  // from host.podman.internal (Podman hostname alias), from
  // host.containers.internal (Podman/Buildah/CRI-O documented host
  // gateway hostname), from 172.17.0.1 (Docker Engine docker0 bridge
  // gateway), from 172.18.0.1 (Compose user-defined bridge), and from
  // allowlisted localhost. Rootful Podman on Linux defaults to
  // 10.88.0.0/16 (CNI or netavark `podman` network) and exposes
  // 10.88.0.1 as that network's gateway. Node keeps hostname 10.88.0.1,
  // which is not the exact loopback allowlist; a gvproxy-`.1`-only or
  // docker0-only blocklist that still treated the Podman CNI gateway as
  // local would still miss it. A soak there would hit the Podman
  // bridge, not the API on localhost.
  const url = 'http://10.88.0.1:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
