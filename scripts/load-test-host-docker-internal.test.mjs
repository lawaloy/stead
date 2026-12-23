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

test('the load test refuses host.docker.internal before opening a connection', () => {
  // Distinct from allowlisted localhost, from localhost.localdomain
  // (NIS/Debian FQDN), and from trailing-dot localhost. Docker Desktop and
  // this repo's android-container add host.docker.internal as the host
  // gateway. Node keeps hostname host.docker.internal, which is not the
  // exact loopback allowlist; a soak there would hit the Docker host, not
  // the API on localhost.
  const url = 'http://host.docker.internal:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
