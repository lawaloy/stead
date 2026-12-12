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

test('the load test refuses the GCP metadata hostname before opening a connection', () => {
  // Distinct from 169.254.169.254 (IPv4 link-local metadata address), from
  // 192.168.0.1 (RFC 1918 private), from host.docker.internal (container
  // gateway), and from allowlisted localhost. Compute Engine resolves
  // metadata.google.internal to the metadata service. Node keeps hostname
  // metadata.google.internal, which is not the exact loopback allowlist; a
  // soak there would hit instance metadata, not the API on localhost.
  const url = 'http://metadata.google.internal:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
