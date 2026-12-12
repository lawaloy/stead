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

test('the load test rejects scientific-notation values below each floor before contacting the API', () => {
  // Distinct from 0.5 s, Infinity, 1e309, and NaN. Number('1e-1') is 0.1;
  // parseInt('1e-1') is 1, which would pass both floors and start a soak.
  const users = run(['--users=1e-1', '--duration=1']);
  assert.notEqual(users.status, 0);
  assert.match(
    `${users.stderr}${users.stdout}`,
    /--users must be an integer from 1 to 500/,
  );

  for (const value of ['1e-1', '1e-2']) {
    const duration = run(['--users', '1', `--duration=${value}`]);
    assert.notEqual(duration.status, 0, value);
    assert.match(
      `${duration.stderr}${duration.stdout}`,
      /--duration must be at least 1 second/,
      value,
    );
  }
});
