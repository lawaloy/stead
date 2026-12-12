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

test('the load test rejects a non-finite user count before contacting the API', () => {
  // Distinct from 0 / 501 / 1.5 / -1: Infinity and NaN are numbers Number()
  // accepts. Infinity fails the 500 cap, but NaN fails both range checks
  // (`NaN < 1` and `NaN > 500` are false). Dropping isInteger would start a
  // 0-user soak that exits 0, or try to spawn Infinity virtual users.
  for (const value of ['Infinity', '-Infinity', 'NaN']) {
    const result = run([`--users=${value}`, '--duration', '1']);
    assert.notEqual(result.status, 0, value);
    assert.match(
      `${result.stderr}${result.stdout}`,
      /--users must be an integer from 1 to 500/,
      value,
    );
  }
});
