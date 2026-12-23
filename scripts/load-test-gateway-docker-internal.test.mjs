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

test('the load test refuses gateway.docker.internal before opening a connection', () => {
  // Distinct from allowlisted localhost, from host.docker.internal (Docker
  // Desktop host IP from a container), and from host.containers.internal
  // (Podman host gateway). Docker Desktop aliases the host's default
  // gateway as gateway.docker.internal. Node keeps hostname
  // gateway.docker.internal, which is not the exact loopback allowlist; a
  // soak there would hit the host gateway, not the API on localhost.
  const url = 'http://gateway.docker.internal:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
