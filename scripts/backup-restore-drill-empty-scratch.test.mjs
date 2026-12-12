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

test('the restore drill rejects an empty or whitespace scratch name before contacting Postgres', () => {
  // Distinct from uppercase, hyphen, over-length, and quoted-SQL names: an
  // empty identifier would otherwise become CREATE DATABASE "".
  const source = ['--source-url', 'postgresql://localhost/stead'];
  for (const [value, label] of [
    ['', 'empty'],
    [' ', 'whitespace'],
    ['\t', 'tab'],
  ]) {
    const result = run([...source, `--scratch-db=${value}`]);
    assert.notEqual(result.status, 0, label);
    assert.match(
      output(result),
      /--scratch-db must be a lowercase Postgres identifier/,
      label,
    );
    assert.doesNotMatch(output(result), /psql failed|pg_dump failed/, label);
  }
});
