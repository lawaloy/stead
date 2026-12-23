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

test('the load test rejects a positive duration under one second before contacting the API', () => {
  // Distinct from --duration 0 / abc: 0.5 s is finite and positive but
  // 500 ms is still below the 1 s floor, so the script must exit before fetch.
  const result = run(['--users', '1', '--duration', '0.5']);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /--duration must be at least 1 second/,
  );
});
