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

test('the load test refuses docker.for.win.localhost before opening a connection', () => {
  // Distinct from docker.for.win.host.internal (older Docker Desktop for
  // Windows host.internal alias), from docker.for.mac.localhost (older
  // Docker for Mac *.localhost alias), from docker.for.mac.host.internal,
  // from host.docker.internal (current Docker Desktop / this repo's
  // android-container host gateway), and from allowlisted localhost /
  // localhost.localdomain. Older Docker Desktop for Windows still
  // resolves docker.for.win.localhost to the Windows host. Node keeps
  // hostname docker.for.win.localhost, which is not the exact loopback
  // allowlist; an endsWith("host.internal") or Mac-only *.localhost
  // blocklist that still treated docker.for.win.localhost as loopback
  // would still miss it. A soak there would hit the Docker host, not the
  // API on localhost.
  const url = 'http://docker.for.win.localhost:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
