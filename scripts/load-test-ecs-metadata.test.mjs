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

test('the load test refuses the AWS ECS task-metadata address before opening a connection', () => {
  // Distinct from 169.254.169.254 (IPv4 link-local AWS/GCP/Azure IMDS),
  // from 169.254.16.254 (OpenNebula), from 169.254.42.42 (Scaleway), from
  // 169.254.0.23 (Tencent Cloud CVM), and from 10.20.0.4 (GCP metadata
  // IPv4). ECS tasks reach container metadata at 169.254.170.2, a
  // different link-local address than the well-known .169.254 endpoint.
  // Node keeps hostname 169.254.170.2, which is not the exact loopback
  // allowlist; blocking only 169.254.169.254 would still miss it. A soak
  // there would hit ECS task metadata, not the API on localhost.
  const url = 'http://169.254.170.2:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
