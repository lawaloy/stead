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

test('the load test refuses IPv4-mapped cloud-metadata before opening a connection', () => {
  // Distinct from 169.254.169.254 (IPv4 metadata), from [::ffff:127.0.0.1]
  // (mapped loopback, canonical [::ffff:7f00:1]), and from [fd00:ec2::254]
  // (AWS IMDS unique-local). Node canonicalizes [::ffff:169.254.169.254] to
  // [::ffff:a9fe:a9fe], which must not match the loopback allowlist. A soak
  // there would hit instance metadata, not the API on localhost.
  const url = 'http://[::ffff:169.254.169.254]:3000';
  assert.equal(new URL(url).hostname, '[::ffff:a9fe:a9fe]');
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
