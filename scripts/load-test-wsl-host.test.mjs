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

test('the load test refuses host.wsl.internal before opening a connection', () => {
  // Distinct from host.docker.internal (Docker Desktop / this repo's
  // android-container host gateway), from host.containers.internal
  // (Podman / Buildah / CRI-O host gateway), from host.lima.internal
  // (Lima / Colima VM host), from host.colima.internal (Colima host),
  // from host.podman.internal (Podman machine host), and from
  // host.testcontainers.internal (Testcontainers 1.19+ host). WSL2
  // (Windows 11 / recent WSL) adds host.wsl.internal as the Windows host
  // from a Linux guest. Node keeps that hostname, which is not the exact
  // loopback allowlist; an endsWith("docker.internal") or
  // host.lima.internal-only blocklist would still miss it. A soak there
  // would hit the Windows host, not the API on localhost.
  const url = 'http://host.wsl.internal:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
