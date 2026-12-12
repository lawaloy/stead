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

test('the load test rejects a NaN duration before contacting the API', () => {
  // Distinct from Infinity duration and from --users=NaN. Number("NaN") * 1000
  // is NaN; NaN < 1 s is false, so dropping isFinite would still run auth
  // setup fetches even though the soak loop never iterates.
  for (const value of ['NaN', 'nan', 'NAN']) {
    const result = run(['--users', '1', `--duration=${value}`]);
    assert.notEqual(result.status, 0, value);
    assert.match(
      `${result.stderr}${result.stdout}`,
      /--duration must be at least 1 second/,
      value,
    );
  }
});
