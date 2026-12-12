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

test('the load test rejects a plus-prefixed NaN duration before contacting the API', () => {
  // Distinct from NaN / nan / NAN and from +Infinity: Number('+NaN') is NaN.
  // A denylist of those tokens would still start a soak. NaN < 1000 is false,
  // so dropping isFinite also false-starts a soak whose deadline is never
  // reached.
  const result = run(['--users', '1', '--duration=+NaN']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /--duration must be at least 1 second/,
  );
});
