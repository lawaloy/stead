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

test('the load test refuses the microk8s default ClusterIP before opening a connection', () => {
  // Distinct from kubernetes.default / kubernetes.default.svc /
  // kubernetes.default.svc.cluster.local (hostname-only in-cluster API
  // Service DNS), from kind-control-plane (KIND node hostname), from
  // 10.96.0.1 (kubeadm kubernetes.default ClusterIP on 10.96.0.0/12),
  // from 10.43.0.1 (k3s kubernetes.default ClusterIP on 10.43.0.0/16),
  // from 10.88.0.1 (Podman CNI default bridge), from 10.0.3.1 (LXC/LXD
  // lxcbr0/lxdbr0 host gateway), and from allowlisted localhost.
  // microk8s installs the kubernetes.default Service on Cluster CIDR
  // 10.152.183.0/24 and exposes 10.152.183.1 as that Service's ClusterIP.
  // Node keeps hostname 10.152.183.1, which is not the exact loopback
  // allowlist; a kubernetes.default* hostname-only blocklist that still
  // treated the numeric ClusterIP as local would still miss it. A kubeadm
  // 10.96.0.1-only or k3s 10.43.0.1-only check would still miss
  // microk8s's default CIDR. A soak there would hit the microk8s
  // apiserver ClusterIP, not the API on localhost.
  const url = 'http://10.152.183.1:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
