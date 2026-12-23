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

test('the load test refuses host.testcontainers.internal before opening a connection', () => {
  // Distinct from host.docker.internal (Docker Desktop / this repo's
  // android-container host gateway), from host.containers.internal
  // (Podman / Buildah / CRI-O host gateway), from
  // docker.for.linux.host.internal (older Docker Desktop for Linux),
  // from vm.docker.internal (Docker Desktop Linux VM), and from
  // dns.docker.internal (Docker Desktop embedded DNS). Testcontainers
  // 1.19+ adds host.testcontainers.internal as the host from inside a
  // started container. Node keeps that hostname, which is not the exact
  // loopback allowlist; an endsWith("docker.internal") or
  // host.containers.internal-only blocklist would still miss it. A soak
  // there would hit the Testcontainers host, not the API on localhost.
  const url = 'http://host.testcontainers.internal:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
