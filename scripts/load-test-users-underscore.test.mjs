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

test('the load test rejects underscore-grouped user counts before contacting the API', () => {
  // Distinct from scientific 1e3 (Number is 1000, over the cap) and from the
  // NaN token. Number('1_000') is NaN, so isInteger fails. parseInt('1_000')
  // is 1 and parseInt('10_000') is 10, which would pass both floors and
  // start OTP fetches.
  for (const value of ['1_000', '10_000']) {
    const result = run([`--users=${value}`, '--duration', '1']);
    assert.notEqual(result.status, 0, value);
    assert.match(
      `${result.stderr}${result.stdout}`,
      /--users must be an integer from 1 to 500/,
      value,
    );
  }
});
