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

test('the load test refuses the Docker Compose user-defined bridge gateway before opening a connection', () => {
  // Distinct from 172.17.0.1 (Docker Engine docker0 default bridge
  // gateway), from 192.168.64.1 (Lima / Colima / macOS vmnet host),
  // from 192.168.65.2 (Docker Desktop LinuxKit vpnkit host), from
  // 10.0.75.1 (Docker Desktop Hyper-V NAT host), and from allowlisted
  // localhost. Compose and `docker network create` allocate the first
  // user-defined bridge on 172.18.0.0/16 and expose 172.18.0.1 as that
  // network's gateway on the host. Node keeps hostname 172.18.0.1,
  // which is not the exact loopback allowlist; a docker0-only
  // 172.17.0.0/16 blocklist that still treated later Compose bridges as
  // local would still miss it. A soak there would hit the Compose
  // gateway, not the API on localhost.
  const url = 'http://172.18.0.1:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
