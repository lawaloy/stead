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

test('the load test refuses the Lima macOS vmnet host before opening a connection', () => {
  // Distinct from host.lima.internal (Lima / Colima VM host hostname),
  // from 192.168.65.2 (Docker Desktop LinuxKit vpnkit host), from
  // 10.0.75.1 (Docker Desktop Hyper-V NAT host), from 172.17.0.1
  // (Docker Engine docker0 bridge gateway), and from allowlisted
  // localhost. Lima, Colima, and macOS vmnet expose the host gateway at
  // 192.168.64.1 on 192.168.64.0/24. Node keeps hostname 192.168.64.1,
  // which is not the exact loopback allowlist; a 192.168.65.0/24-only
  // or host.lima.internal-only blocklist that still treated
  // 192.168.64.0/24 as local would still miss it. A soak there would
  // hit the Lima host, not the API on localhost.
  const url = 'http://192.168.64.1:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
