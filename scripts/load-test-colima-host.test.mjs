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

test('the load test refuses host.colima.internal before opening a connection', () => {
  // Distinct from host.lima.internal (Lima's VM host; Colima is built on
  // Lima and also publishes this Colima-specific alias), from
  // host.docker.internal (Docker Desktop / this repo's android-container
  // host gateway), from host.containers.internal (Podman/Buildah/CRI-O
  // host gateway), from host.orbstack.internal (OrbStack Linux machines),
  // from host.k3d.internal (k3d host gateway), from
  // host.rancher-desktop.internal (Rancher Desktop VM host), and from
  // host.minikube.internal (Minikube VM host). Colima guests resolve
  // host.colima.internal to the Mac or Linux host. Node keeps that
  // hostname, which is not the exact loopback allowlist; an
  // endsWith("lima.internal") blocklist would still miss it. A soak there
  // would hit the Colima host, not the API on localhost.
  const url = 'http://host.colima.internal:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
