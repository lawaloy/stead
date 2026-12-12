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

test('the load test rejects an invalid base URL before opening a connection', () => {
  for (const url of ['not-a-url', '', 'http://']) {
    const result = run(['--base-url', url, '--users', '1', '--duration', '1']);
    assert.notEqual(result.status, 0, url);
    assert.match(`${result.stderr}${result.stdout}`, /Invalid URL/, url);
  }
});
