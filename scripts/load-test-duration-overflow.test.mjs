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

test('the load test rejects an overflowing duration before contacting the API', () => {
  // Distinct from the Infinity token and from NaN: 1e309 / 1e+309 parse as
  // Infinity through Number(), so durationMs is not finite. Dropping isFinite
  // would start a soak whose deadline is never reached.
  for (const value of ['1e309', '1e+309']) {
    const result = run(['--users', '1', `--duration=${value}`]);
    assert.notEqual(result.status, 0, value);
    assert.match(
      `${result.stderr}${result.stdout}`,
      /--duration must be at least 1 second/,
      value,
    );
  }
});
