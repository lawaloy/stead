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

test('the load test refuses docker.orb.internal before opening a connection', () => {
  // Distinct from host.orb.internal (OrbStack Linux-machine alias for the
  // Mac or Windows host), from host.orbstack.internal (third-party /
  // older OrbStack host alias), from host.docker.internal (Docker
  // Desktop / this repo's android-container host gateway), and from
  // docker.for.linux.host.internal (legacy Docker Desktop Linux VM
  // host). Official OrbStack Linux machines resolve docker.orb.internal
  // to published Docker container ports on the Mac or Windows host. Node
  // keeps hostname docker.orb.internal, which is not the exact loopback
  // allowlist; an endsWith("orb.internal") or host.docker.internal-only
  // blocklist that still treated docker.* as local would still miss it.
  // A soak there would hit a published container, not the API on
  // localhost.
  const url = 'http://docker.orb.internal:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
