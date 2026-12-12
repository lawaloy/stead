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

test('the load test refuses host.containers.internal before opening a connection', () => {
  // Distinct from allowlisted localhost, from host.docker.internal (Docker
  // Desktop / this repo's android-container host gateway), and from
  // localhost.localdomain. Podman, Buildah, and CRI-O add
  // host.containers.internal as the host gateway. Node keeps hostname
  // host.containers.internal, which is not the exact loopback allowlist; a
  // soak there would hit the container host, not the API on localhost.
  const url = 'http://host.containers.internal:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
