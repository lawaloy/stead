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

test('the load test refuses the GCP metadata IPv4 address before opening a connection', () => {
  // Distinct from metadata.google.internal (the GCP metadata hostname),
  // from 169.254.169.254 (link-local AWS/GCP/Azure IMDS), from
  // [fd00:ec2::254] (AWS IPv6 IMDS), and from allowlisted 127.0.0.1.
  // Compute Engine also serves metadata at 10.20.0.4. Node keeps hostname
  // 10.20.0.4, which is not the exact loopback allowlist; blocking only
  // 169.254.169.254 or the metadata hostname would still miss this address.
  // A soak there would hit instance metadata, not the API on localhost.
  const url = 'http://10.20.0.4:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
