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

test('the load test refuses the Android emulator host gateway before opening a connection', () => {
  // Distinct from allowlisted 127.0.0.1, from 192.168.0.1 (RFC 1918
  // private), from 169.254.169.254 (IPv4 cloud metadata), and from
  // host.docker.internal (Docker Desktop / this repo's android-container
  // host gateway). 10.0.2.2 is QEMU user-networking and the Android
  // emulator's alias for the host (this repo's androidEmulatorHost). Node
  // keeps that IPv4 hostname, which is not the exact loopback allowlist;
  // a startsWith("127.") or endsWith("localhost") allowlist would still
  // miss it. A soak there would hit the emulator host gateway, not the
  // API on localhost.
  const url = 'http://10.0.2.2:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
