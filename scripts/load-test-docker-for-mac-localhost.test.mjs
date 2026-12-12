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

test('the load test refuses docker.for.mac.localhost before opening a connection', () => {
  // Distinct from docker.for.mac.host.internal (older Docker Desktop for
  // Mac host alias), from docker.for.win.host.internal (older Docker
  // Desktop for Windows host alias), from host.docker.internal (current
  // Docker Desktop / this repo's android-container host gateway), from
  // docker.orb.internal (OrbStack published-container alias), and from
  // allowlisted localhost / localhost.localdomain. Older Docker for Mac
  // still resolves docker.for.mac.localhost to the Mac host. Node keeps
  // hostname docker.for.mac.localhost, which is not the exact loopback
  // allowlist; an endsWith("host.internal") or host.docker.internal-only
  // blocklist that still treated *.localhost as loopback would still miss
  // it. A soak there would hit the Docker host, not the API on localhost.
  const url = 'http://docker.for.mac.localhost:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
