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

test('the load test refuses the OpenNebula metadata address before opening a connection', () => {
  // Distinct from 169.254.169.254 (IPv4 link-local AWS/GCP/Azure IMDS), from
  // 169.254.42.42 (Scaleway IMDS), from 169.254.0.23 (Tencent Cloud CVM
  // IMDS), from 168.63.129.16 (Azure Wire Server), from 100.100.100.200
  // (Alibaba Cloud IMDS), and from 10.20.0.4 (GCP metadata IPv4). OpenNebula
  // contextualization serves instance metadata at 169.254.16.254, a
  // different link-local address than the well-known .169.254 endpoint.
  // Node keeps hostname 169.254.16.254, which is not the exact loopback
  // allowlist; blocking only 169.254.169.254 or 169.254.42.42 would still
  // miss it. A soak there would hit OpenNebula fabric, not the API on
  // localhost.
  const url = 'http://169.254.16.254:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
