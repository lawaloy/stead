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

test('the load test refuses the Huawei CCE default ClusterIP before opening a connection', () => {
  // Distinct from kubernetes.default / kubernetes.default.svc /
  // kubernetes.default.svc.cluster.local (hostname-only in-cluster API
  // Service DNS), from kind-control-plane (KIND node hostname), from
  // 10.96.0.1 (kubeadm kubernetes.default ClusterIP on 10.96.0.0/12),
  // from 10.43.0.1 (k3s kubernetes.default ClusterIP on 10.43.0.0/16),
  // from 10.152.183.1 (microk8s kubernetes.default ClusterIP on
  // 10.152.183.0/24), from 172.30.0.1 (OpenShift kubernetes.default
  // ClusterIP on 172.30.0.0/16), from 10.100.0.1 (Amazon EKS
  // kubernetes.default ClusterIP on 10.100.0.0/16), from 10.245.0.1
  // (DigitalOcean Kubernetes kubernetes.default ClusterIP on
  // 10.245.0.0/16), from 10.128.0.1 (Linode Kubernetes Engine
  // kubernetes.default ClusterIP on 10.128.0.0/16), from 10.3.240.1
  // (Google Kubernetes Engine kubernetes.default ClusterIP on
  // 10.3.240.0/20), from 10.233.0.1 (Kubespray kubernetes.default
  // ClusterIP on 10.233.0.0/18), from 10.32.0.1 (Scaleway Kapsule
  // kubernetes.default ClusterIP on 10.32.0.0/12), from 10.0.0.1
  // (Azure AKS kubernetes.default ClusterIP on 10.0.0.0/16), from
  // 172.21.0.1 (IBM Cloud Kubernetes kubernetes.default ClusterIP on
  // 172.21.0.0/16), from 172.19.0.1 (Alibaba ACK kubernetes.default
  // ClusterIP on 172.19.0.0/16), from 172.17.0.1 (Docker Engine docker0
  // bridge gateway), from 172.18.0.1 (Compose user-defined bridge
  // gateway), from 10.88.0.1 (Podman CNI default bridge), from
  // 10.0.3.1 (LXC/LXD lxcbr0/lxdbr0 host gateway), from 192.168.0.1
  // (generic RFC 1918 example in the loopback suite), and from
  // allowlisted localhost. Huawei Cloud Container Engine (CCE)
  // installs the kubernetes.default Service on the default service
  // CIDR 10.247.0.0/16 and exposes 10.247.0.1 as that Service's
  // ClusterIP. Node keeps hostname 10.247.0.1, which is not the exact
  // loopback allowlist; a kubernetes.default* hostname-only blocklist
  // that still treated the numeric ClusterIP as local would still miss
  // it. A kubeadm 10.96.0.1-only, k3s 10.43.0.1-only, microk8s
  // 10.152.183.1-only, OpenShift 172.30.0.1-only, EKS 10.100.0.1-only,
  // DOKS 10.245.0.1-only, LKE 10.128.0.1-only, GKE 10.3.240.1-only,
  // Kubespray 10.233.0.1-only, Kapsule 10.32.0.1-only, AKS
  // 10.0.0.1-only, IKS 172.21.0.1-only, ACK 172.19.0.1-only, docker0
  // 172.17.0.1-only, or Compose 172.18.0.1-only check would still miss
  // CCE's default CIDR. A soak there would hit the CCE apiserver
  // ClusterIP, not the API on localhost.
  const url = 'http://10.247.0.1:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
