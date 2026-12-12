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

test('the load test rejects a non-finite duration before contacting the API', () => {
  // Distinct from 0 / abc / 0.5 / -1: Infinity is a number Number() accepts,
  // and Infinity * 1000 is still not < 1 s. Dropping the isFinite check
  // would start a soak that never ends.
  for (const value of ['Infinity', '-Infinity']) {
    const result = run(['--users', '1', `--duration=${value}`]);
    assert.notEqual(result.status, 0, value);
    assert.match(
      `${result.stderr}${result.stdout}`,
      /--duration must be at least 1 second/,
      value,
    );
  }
});
