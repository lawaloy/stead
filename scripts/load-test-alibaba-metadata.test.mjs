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

test('the load test refuses the Alibaba Cloud metadata address before opening a connection', () => {
  // Distinct from 169.254.169.254 (IPv4 link-local AWS/GCP/Azure IMDS), from
  // [fd00:ec2::254] (AWS IPv6 IMDS), from metadata.google.internal (GCP
  // metadata hostname), and from 10.20.0.4 (GCP metadata IPv4). Alibaba
  // Cloud serves instance metadata at 100.100.100.200, inside 100.64.0.0/10
  // shared address space. Node keeps hostname 100.100.100.200, which is not
  // the exact loopback allowlist; treating CGNAT or "private" ranges as
  // local would still miss it. A soak there would hit IMDS, not the API on
  // localhost.
  const url = 'http://100.100.100.200:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
