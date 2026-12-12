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

test('the load test refuses kubernetes.default.svc.cluster.local before opening a connection', () => {
  // Distinct from kubernetes.docker.internal (Docker Desktop's embedded
  // Kubernetes API hosts-file alias), from host.docker.internal (Docker
  // Desktop / this repo's android-container host gateway), from
  // gateway.docker.internal (Docker Desktop host default gateway), and from
  // host.containers.internal (Podman/Buildah/CRI-O host gateway). In-cluster
  // workloads resolve kubernetes.default.svc.cluster.local to the
  // Kubernetes API Service. Node keeps that hostname, which is not the
  // exact loopback allowlist; a soak there would hit the cluster API, not
  // the API on localhost.
  const url = 'http://kubernetes.default.svc.cluster.local:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
