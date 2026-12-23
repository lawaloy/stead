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

test('the load test refuses kubernetes.docker.internal before opening a connection', () => {
  // Distinct from host.docker.internal (Docker Desktop / this repo's
  // android-container host gateway), from gateway.docker.internal (Docker
  // Desktop host default gateway), from host.lima.internal (Lima/Colima
  // VM host), and from host.containers.internal (Podman/Buildah/CRI-O
  // host gateway). Docker Desktop writes kubernetes.docker.internal into
  // /etc/hosts for the embedded Kubernetes API. Node keeps hostname
  // kubernetes.docker.internal, which is not the exact loopback
  // allowlist; a soak there would hit the Kubernetes API, not the API on
  // localhost.
  const url = 'http://kubernetes.docker.internal:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
