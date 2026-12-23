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

const output = (result) => `${result.stderr}${result.stdout}`;

test('the restore drill requires a source URL before contacting Postgres', () => {
  const result = run([]);
  assert.notEqual(result.status, 0);
  assert.match(output(result), /Pass --source-url or set DATABASE_URL/);
});

test('the restore drill rejects scratch names that are not Postgres identifiers', () => {
  const source = ['--source-url', 'postgresql://localhost/stead'];
  const cases = [
    ['Stead', 'uppercase'],
    ['1stead', 'leading digit'],
    ['stead-restore', 'hyphen'],
    ['stead;drop', 'punctuation'],
    ['a'.repeat(64), 'longer than 63 characters'],
    ['foo"; drop database stead; --', 'quoted SQL'],
  ];
  for (const [name, label] of cases) {
    const result = run([...source, '--scratch-db', name]);
    assert.notEqual(result.status, 0, label);
    assert.match(
      output(result),
      /--scratch-db must be a lowercase Postgres identifier/,
      label,
    );
  }
});

test('the restore drill refuses a scratch database that matches the source', () => {
  const result = run([
    '--source-url',
    'postgresql://stead:stead@localhost:5432/stead',
    '--scratch-db',
    'stead',
  ]);
  assert.notEqual(result.status, 0);
  assert.match(
    output(result),
    /The scratch database must differ from the source/,
  );
});

test('the restore drill refuses a fragment instead of stripping the query string', () => {
  const result = run([
    '--source-url',
    'postgresql://localhost/stead?sslmode=require#ignored',
    '--scratch-db',
    'stead_restore_drill_1',
  ]);
  assert.notEqual(result.status, 0);
  assert.match(output(result), /must not contain "#"/);
});
