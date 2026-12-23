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

test('the load test refuses the IPv4 cloud-metadata address before opening a connection', () => {
  // Distinct from allowlisted 127.0.0.1, from 192.168.0.1 (RFC 1918 private),
  // from 0.0.0.0 (unspecified), and from [fe80::1] (IPv6 link-local).
  // 169.254.169.254 is IPv4 link-local and the well-known AWS/GCP/Azure/
  // OpenStack instance-metadata address. Node keeps hostname
  // 169.254.169.254, which is not the exact loopback allowlist; a soak there
  // would hit the metadata service, not the API on localhost.
  const url = 'http://169.254.169.254:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
