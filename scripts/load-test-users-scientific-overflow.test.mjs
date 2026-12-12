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

test('the load test rejects a scientific-notation user count above the cap before contacting the API', () => {
  // Distinct from 1e-1 underflow, duration 1e309, and the Infinity token.
  // Number('1e3') is 1000, over the 500 cap. parseInt('1e3') is 1, which
  // would pass both floors and start OTP fetches.
  for (const value of ['1e3', '1e+3']) {
    const result = run([`--users=${value}`, '--duration', '1']);
    assert.notEqual(result.status, 0, value);
    assert.match(
      `${result.stderr}${result.stdout}`,
      /--users must be an integer from 1 to 500/,
      value,
    );
  }
});
