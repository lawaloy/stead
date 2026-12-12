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

test('the load test refuses docker.for.mac.host.internal before opening a connection', () => {
  // Distinct from host.docker.internal (current Docker Desktop / this
  // repo's android-container host gateway), from gateway.docker.internal
  // (Docker Desktop host default gateway), from kubernetes.docker.internal
  // (Docker Desktop's embedded Kubernetes API hosts-file alias), from
  // host.orbstack.internal (OrbStack Linux-machine host), and from
  // host.lima.internal (Lima/Colima VM host). Older Docker Desktop for Mac
  // still resolves docker.for.mac.host.internal to the Mac host. Node keeps
  // that hostname, which is not the exact loopback allowlist; a soak there
  // would hit the Docker host, not the API on localhost.
  const url = 'http://docker.for.mac.host.internal:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
