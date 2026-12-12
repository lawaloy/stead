import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(
  new URL('./backup-restore-drill.mjs', import.meta.url),
);

const env = { ...process.env };
delete env.DATABASE_URL;

const run = (args) =>
  spawnSync(process.execPath, [script, ...args], {
    encoding: 'utf8',
    env,
    timeout: 5_000,
  });

test('the restore drill rejects an invalid source URL before contacting Postgres', () => {
  const result = run([
    '--source-url',
    'not-a-url',
    '--scratch-db',
    'stead_restore_drill_1',
  ]);
  assert.notEqual(result.status, 0);
  assert.match(`${result.stderr}${result.stdout}`, /Invalid URL/);
});
