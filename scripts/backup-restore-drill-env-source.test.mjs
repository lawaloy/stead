import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(
  new URL('./backup-restore-drill.mjs', import.meta.url),
);

const run = (args, extraEnv = {}) => {
  const env = { ...process.env };
  delete env.DATABASE_URL;
  Object.assign(env, extraEnv);
  return spawnSync(process.execPath, [script, ...args], {
    encoding: 'utf8',
    env,
    timeout: 5_000,
  });
};

const output = (result) => `${result.stderr}${result.stdout}`;

test('the restore drill uses DATABASE_URL when --source-url is omitted', () => {
  const result = run(['--scratch-db', 'stead'], {
    DATABASE_URL: 'postgresql://stead:stead@localhost:5432/stead',
  });
  assert.notEqual(result.status, 0);
  assert.match(
    output(result),
    /The scratch database must differ from the source/,
  );
});

test('the restore drill matches a percent-encoded source database to the scratch name', () => {
  const result = run([
    '--source-url',
    'postgresql://localhost/stead%5frestore',
    '--scratch-db',
    'stead_restore',
  ]);
  assert.notEqual(result.status, 0);
  assert.match(
    output(result),
    /The scratch database must differ from the source/,
  );
});
