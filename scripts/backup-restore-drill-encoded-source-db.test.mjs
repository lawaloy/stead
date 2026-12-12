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

test('the restore drill refuses an encoded source database name that matches scratch', () => {
  // Distinct from the unencoded /stead vs --scratch-db stead case. Node leaves
  // %73 in pathname; libpq would still connect to "stead". Comparing the raw
  // path would let the drill dump and restore onto the source database.
  const result = run([
    '--source-url',
    'postgresql://localhost/%73tead',
    '--scratch-db',
    'stead',
  ]);
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stderr}${result.stdout}`,
    /The scratch database must differ from the source/,
  );
});
