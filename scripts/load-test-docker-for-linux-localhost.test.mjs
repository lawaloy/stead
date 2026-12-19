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

test('the load test refuses docker.for.linux.localhost before opening a connection', () => {
  // Distinct from docker.for.linux.host.internal (older Docker Desktop
  // for Linux host alias), from docker.for.mac.localhost (older Docker
  // Desktop for Mac *.localhost), from docker.for.win.localhost (older
  // Docker Desktop for Windows *.localhost), from host.docker.internal
  // (current Docker Desktop / this repo's android-container host
  // gateway), and from allowlisted localhost. Older Docker Desktop for
  // Linux still resolves docker.for.linux.localhost to the Linux host.
  // Node keeps that hostname, which is not the exact loopback
  // allowlist; an endsWith("host.internal") or Mac/Windows-localhost
  // blocklist that still treated linux *.localhost as loopback would
  // still miss it. A soak there would hit the Docker host, not the API
  // on localhost.
  const url = 'http://docker.for.linux.localhost:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
