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

test('the load test rejects a scientific-notation zero duration before contacting the API', () => {
  // Distinct from the '0' token, from 0.5 s, and from 1e-1 / 1e-2: Number('0e0')
  // is 0, so durationMs is 0. A denylist of '0' still starts a soak. Virtual
  // users request an OTP before the duration loop, so a 0 s deadline still
  // fetches.
  const result = run(['--users', '1', '--duration=0e0']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /--duration must be at least 1 second/,
  );
});
