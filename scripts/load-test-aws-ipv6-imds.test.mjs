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

test('the load test refuses the AWS IPv6 IMDS address before opening a connection', () => {
  // Distinct from 169.254.169.254 (IPv4 link-local metadata), from
  // metadata.google.internal (GCP metadata hostname), and from [fe80::1]
  // (IPv6 link-local). AWS IMDS v2 listens on fd00:ec2::254, a unique-local
  // (RFC 4193) address, not the loopback allowlist. Node keeps hostname
  // [fd00:ec2::254]; a soak there would hit instance credentials, not the
  // API on localhost.
  const url = 'http://[fd00:ec2::254]:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
