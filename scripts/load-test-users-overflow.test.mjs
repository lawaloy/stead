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

test('the load test rejects an overflowing user count before contacting the API', () => {
  // Distinct from --users=1e3 (finite 1000, over the cap), duration 1e309,
  // and the Infinity token. Number('1e309') is Infinity, so isInteger fails.
  // parseInt('1e309') is 1, which would pass both floors and start OTP fetches.
  for (const value of ['1e309', '1e+309']) {
    const result = run([`--users=${value}`, '--duration', '1']);
    assert.notEqual(result.status, 0, value);
    assert.match(
      `${result.stderr}${result.stdout}`,
      /--users must be an integer from 1 to 500/,
      value,
    );
  }
});
