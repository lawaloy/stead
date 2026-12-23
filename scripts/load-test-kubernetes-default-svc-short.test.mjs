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

test('the load test refuses kubernetes.default.svc before opening a connection', () => {
  // Distinct from kubernetes.default.svc.cluster.local (the in-cluster
  // Kubernetes API Service FQDN), from kubernetes.docker.internal (Docker
  // Desktop's embedded Kubernetes API hosts-file alias), from
  // host.docker.internal (Docker Desktop / this repo's android-container
  // host gateway), and from control-plane.minikube.internal (Minikube's
  // control-plane node). Pods whose search domain includes cluster.local
  // resolve kubernetes.default.svc to the same Service. Node keeps
  // hostname kubernetes.default.svc, which is not the exact loopback
  // allowlist; an endsWith("cluster.local") blocklist would still miss
  // it. A soak there would hit the cluster API, not the API on localhost.
  const url = 'http://kubernetes.default.svc:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
