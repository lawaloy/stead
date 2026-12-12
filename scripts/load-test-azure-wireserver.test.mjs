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

test('the load test refuses the Azure Wire Server address before opening a connection', () => {
  // Distinct from 169.254.169.254 (IPv4 link-local AWS/GCP/Azure IMDS), from
  // 100.100.100.200 (Alibaba Cloud IMDS), from 10.20.0.4 (GCP metadata
  // IPv4), and from [fd00:ec2::254] (AWS IPv6 IMDS). Azure VMs reach the
  // Wire Server / health probe at 168.63.129.16, a public address Azure
  // hijacks on-link. Node keeps hostname 168.63.129.16, which is not the
  // exact loopback allowlist; blocking only 169.254.169.254 or RFC 1918
  // ranges would still miss it. A soak there would hit Azure fabric, not
  // the API on localhost.
  const url = 'http://168.63.129.16:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
