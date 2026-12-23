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

test('the load test refuses vm.docker.internal before opening a connection', () => {
  // Distinct from host.docker.internal (Docker Desktop / this repo's
  // android-container host gateway), from gateway.docker.internal (Docker
  // Desktop host default gateway), from kubernetes.docker.internal (Docker
  // Desktop embedded Kubernetes API), and from docker.for.linux.host.internal
  // (older Docker Desktop for Linux host). Docker Desktop adds
  // vm.docker.internal as the Linux VM, not the host. Node keeps that
  // hostname, which is not the exact loopback allowlist; an
  // endsWith("host.internal") or host/gateway-only blocklist would still
  // miss it. A soak there would hit the Docker Desktop VM, not the API on
  // localhost.
  const url = 'http://vm.docker.internal:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
