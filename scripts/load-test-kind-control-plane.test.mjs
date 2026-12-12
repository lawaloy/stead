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

test('the load test refuses kind-control-plane before opening a connection', () => {
  // Distinct from control-plane.minikube.internal (Minikube's control-plane
  // node), from kubernetes.default.svc (short in-cluster API Service DNS),
  // from kubernetes.default.svc.cluster.local (the cluster.local FQDN), and
  // from kubernetes.docker.internal (Docker Desktop's embedded Kubernetes
  // API hosts-file alias). KIND names the default cluster's control-plane
  // node kind-control-plane, an unqualified hostname with no .internal or
  // cluster.local suffix. Node keeps that hostname, which is not the exact
  // loopback allowlist; an endsWith(".internal") or endsWith("cluster.local")
  // blocklist would still miss it. A soak there would hit the KIND API
  // server, not the API on localhost.
  const url = 'http://kind-control-plane:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
