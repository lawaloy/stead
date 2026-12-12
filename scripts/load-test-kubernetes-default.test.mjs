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

test('the load test refuses kubernetes.default before opening a connection', () => {
  // Distinct from kubernetes.default.svc (pods whose search domain
  // includes cluster.local), from kubernetes.default.svc.cluster.local
  // (the in-cluster Kubernetes API Service FQDN), from
  // kubernetes.docker.internal (Docker Desktop's embedded Kubernetes API
  // hosts-file alias), and from kind-control-plane (kind node name).
  // Pods whose search domain includes svc.cluster.local resolve
  // kubernetes.default to the same Service. Node keeps hostname
  // kubernetes.default, which is not the exact loopback allowlist; an
  // endsWith(".svc") or endsWith("cluster.local") blocklist would still
  // miss it. A soak there would hit the cluster API, not the API on
  // localhost.
  const url = 'http://kubernetes.default:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
