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

test('the load test refuses the CloudStack metadata address before opening a connection', () => {
  // Distinct from 169.254.169.254 (IPv4 link-local AWS/GCP/Azure IMDS), from
  // 10.20.0.4 (GCP metadata IPv4), from 100.100.100.200 (Alibaba Cloud
  // IMDS), and from 169.254.0.23 (Tencent Cloud CVM). Apache CloudStack
  // virtual routers serve guest metadata at 10.1.1.1, an RFC 1918 address
  // that is not the loopback allowlist. Node keeps hostname 10.1.1.1;
  // blocking only 169.254.169.254 or treating "10.20.0.4" as the only
  // private metadata IP would still miss it. A soak there would hit
  // CloudStack metadata, not the API on localhost.
  const url = 'http://10.1.1.1:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
