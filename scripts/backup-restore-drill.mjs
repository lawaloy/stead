#!/usr/bin/env node
// Backup and restore drill for the Stead Postgres database.
// 1. pg_dump the source (custom format), 2. restore it into a new scratch
// database, 3. compare per-table row counts and applied Prisma migrations
// between source and restore, and check the restore has every migration in
// api/prisma/migrations, 4. drop the scratch database and delete the dump.
//
// Host-agnostic: it needs only pg_dump, pg_restore, and psql on PATH, or a
// container that has them (--docker <container>; URLs then resolve inside
// the container). It never writes to the source database. See
// docs/backup-restore.md.
import { spawnSync } from 'node:child_process';
import { readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

const { values: args } = parseArgs({
  options: {
    'source-url': { type: 'string', default: process.env.DATABASE_URL },
    'scratch-db': {
      type: 'string',
      default: `stead_restore_drill_${Date.now()}`,
    },
    docker: { type: 'string' },
    keep: { type: 'boolean', default: false },
  },
});

if (!args['source-url'])
  throw new Error('Pass --source-url or set DATABASE_URL.');
const scratchDb = args['scratch-db'];
if (!/^[a-z_][a-z0-9_]{0,62}$/.test(scratchDb))
  throw new Error('--scratch-db must be a lowercase Postgres identifier.');

// Prisma URLs carry ?schema=; libpq tools do not accept it.
const source = new URL(args['source-url']);
const schema = source.searchParams.get('schema') ?? 'public';
source.search = '';
const sourceDb = decodeURIComponent(source.pathname.slice(1));
if (sourceDb === scratchDb)
  throw new Error('The scratch database must differ from the source.');
const urlFor = (database) => {
  const url = new URL(source);
  url.pathname = `/${database}`;
  return url.toString();
};
const scratchUrl = urlFor(scratchDb);
const maintenanceUrl = urlFor('postgres');

function run(tool, toolArgs) {
  const [command, commandArgs] = args.docker
    ? ['docker', ['exec', args.docker, tool, ...toolArgs]]
    : [tool, toolArgs];
  const result = spawnSync(command, commandArgs, { encoding: 'utf8' });
  if (result.status !== 0)
    throw new Error(
      `${tool} failed (${result.status ?? result.error?.message}): ${result.stderr.trim()}`,
    );
  return result.stdout;
}

const psql = (url, sql) =>
  run('psql', [url, '-v', 'ON_ERROR_STOP=1', '-At', '-F', '\t', '-c', sql])
    .trim()
    .split('\n')
    .filter(Boolean);

const literal = (value) => `'${value.replaceAll("'", "''")}'`;
const rowCounts = (url) =>
  new Map(
    psql(
      url,
      `select table_name, (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', table_schema, table_name), false, true, '')))[1]::text
       from information_schema.tables
       where table_schema = ${literal(schema)} and table_type = 'BASE TABLE'
       order by table_name`,
    ).map((line) => line.split('\t')),
  );
const migrations = (url) =>
  psql(
    url,
    `select migration_name || ':' || checksum from "${schema}"._prisma_migrations
     where finished_at is not null and rolled_back_at is null
     order by migration_name`,
  );

const dumpPath = args.docker
  ? `/tmp/${scratchDb}.dump`
  : join(tmpdir(), `${scratchDb}.dump`);
const started = Date.now();
let created = false;
try {
  console.log(`Dumping ${sourceDb} (schema ${schema})...`);
  run('pg_dump', [
    '--format=custom',
    `--schema=${schema}`,
    '--no-owner',
    '--file',
    dumpPath,
    source.toString(),
  ]);
  const sourceCounts = rowCounts(source.toString());
  const sourceMigrations = migrations(source.toString());

  console.log(`Restoring into scratch database ${scratchDb}...`);
  psql(maintenanceUrl, `create database "${scratchDb}"`);
  created = true;
  run('pg_restore', [
    '--exit-on-error',
    '--no-owner',
    '--no-privileges',
    '--dbname',
    scratchUrl,
    dumpPath,
  ]);
  const restoredCounts = rowCounts(scratchUrl);
  const restoredMigrations = migrations(scratchUrl);

  const problems = [];
  for (const [table, count] of sourceCounts) {
    const restored = restoredCounts.get(table);
    if (restored !== count)
      problems.push(
        `${table}: source ${count}, restored ${restored ?? 'missing'}`,
      );
  }
  if (sourceMigrations.join() !== restoredMigrations.join())
    problems.push('Applied migrations differ between source and restore.');
  const repoMigrations = readdirSync(
    new URL('../api/prisma/migrations/', import.meta.url),
    { withFileTypes: true },
  )
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  const restoredNames = new Set(restoredMigrations.map((m) => m.split(':')[0]));
  const missing = repoMigrations.filter((name) => !restoredNames.has(name));
  if (missing.length)
    problems.push(`Restore lacks repository migrations: ${missing.join(', ')}`);

  console.table(
    [...sourceCounts].map(([table, count]) => ({
      table,
      source: Number(count),
      restored: Number(restoredCounts.get(table) ?? -1),
    })),
  );
  console.log(
    `Migrations: ${restoredMigrations.length} applied in restore, ${repoMigrations.length} in repository.`,
  );
  const seconds = ((Date.now() - started) / 1_000).toFixed(1);
  if (problems.length) {
    console.error(
      `Drill FAILED after ${seconds} s:\n- ${problems.join('\n- ')}`,
    );
    process.exitCode = 1;
  } else {
    console.log(
      `Drill PASSED in ${seconds} s: ${sourceCounts.size} tables and all migrations match.`,
    );
  }
} finally {
  if (args.docker) run('rm', ['-f', dumpPath]);
  else rmSync(dumpPath, { force: true });
  if (created && !args.keep)
    psql(maintenanceUrl, `drop database if exists "${scratchDb}"`);
}
