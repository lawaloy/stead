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

test('the load test rejects negative user and duration values before contacting the API', () => {
  // Distinct from 0 / 501 / 1.5 / 0.5 / abc: -1 is a finite integer, but
  // still below each floor. parseArgs needs --flag=-1 so the leading dash
  // is a value, not another option.
  const users = run(['--users=-1']);
  assert.notEqual(users.status, 0);
  assert.match(
    `${users.stderr}${users.stdout}`,
    /--users must be an integer from 1 to 500/,
  );

  const duration = run(['--duration=-1']);
  assert.notEqual(duration.status, 0);
  assert.match(
    `${duration.stderr}${duration.stdout}`,
    /--duration must be at least 1 second/,
  );
});
