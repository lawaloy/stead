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

test('the load test refuses host.minikube.internal before opening a connection', () => {
  // Distinct from host.docker.internal (Docker Desktop / this repo's
  // android-container host gateway), from host.lima.internal (Lima/Colima
  // VM host), from host.containers.internal (Podman/Buildah/CRI-O host
  // gateway), and from kubernetes.default.svc.cluster.local (in-cluster
  // Kubernetes API Service DNS). Minikube adds host.minikube.internal as
  // the VM host from inside the cluster. Node keeps that hostname, which
  // is not the exact loopback allowlist; a soak there would hit the
  // Minikube host, not the API on localhost.
  const url = 'http://host.minikube.internal:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
