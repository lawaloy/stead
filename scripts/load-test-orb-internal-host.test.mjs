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

test('the load test refuses host.orb.internal before opening a connection', () => {
  // Distinct from host.orbstack.internal (third-party / older OrbStack
  // host alias), from host.docker.internal (Docker Desktop / this repo's
  // android-container host gateway), from host.lima.internal (Lima/Colima
  // VM host), and from docker.orb.internal (OrbStack Linux-machine alias
  // for published Docker container ports). Official OrbStack Linux
  // machines resolve host.orb.internal to the Mac or Windows host. Node
  // keeps hostname host.orb.internal, which is not the exact loopback
  // allowlist; an endsWith("orbstack.internal") or host.docker.internal-
  // only blocklist would still miss it. A soak there would hit the
  // OrbStack host, not the API on localhost.
  const url = 'http://host.orb.internal:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
