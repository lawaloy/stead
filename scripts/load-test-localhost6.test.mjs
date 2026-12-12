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

test('the load test refuses localhost6 before opening a connection', () => {
  // Distinct from localhost (allowlisted) and from localhost. (trailing-dot
  // FQDN of that same label). Linux /etc/hosts often aliases localhost6 to
  // ::1; Node keeps hostname localhost6, which must not match the loopback
  // allowlist. A soak there is not the local API just because the label
  // starts with localhost.
  const url = 'http://localhost6:3000';
  const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /Refusing a non-loopback API/,
  );
});
