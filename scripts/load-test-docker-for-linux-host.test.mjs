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

test('the load test refuses docker.for.linux.host.internal before opening a connection', () => {
  // Distinct from docker.for.mac.host.internal (older Docker Desktop for
  // Mac), from docker.for.win.host.internal (older Docker Desktop for
  // Windows / Docker Toolbox), from host.docker.internal (current Docker
  // Desktop / this repo's android-container host gateway), from
  // gateway.docker.internal (Docker Desktop host default gateway), and
  // from host.containers.internal (Podman/Buildah/CRI-O host gateway).
  // Older Docker Desktop for Linux still resolves
  // docker.for.linux.host.internal to the Linux host. Node keeps that
  // hostname, which is not the exact loopback allowlist; an
  // endsWith("mac.host.internal") or Mac/Windows-only blocklist would
  // still miss it. A soak there would hit the Docker host, not the API on
  // localhost.
  const url = 'http://docker.for.linux.host.internal:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
