#!/usr/bin/env node
// Backup and restore drill for the Stead Postgres database.
// 1. pg_dump the source (custom format), 2. restore it into a new scratch
// database, 3. compare per-table row counts and applied Prisma migrations
// between source and restore, and check the restore has every migration in
// api/prisma/migrations, 4. drill the deletion replay in scratch databases
// (add a drill account, back up, delete it through the API's deletion path,
// restore, replay the deletion ledger, check it is gone and a second replay
// is a no-op), 5. drop the scratch databases and delete the dumps.
//
// Host-agnostic: it needs only pg_dump, pg_restore, and psql on PATH, or a
// container that has them (--docker <container>; URLs then resolve inside
// the container). It never writes to the source database. See
// docs/backup-restore.md.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import {
  libpqConnectionUrl,
  prismaConnectionUrl,
  withDatabase,
} from './postgres-connection-url.mjs';

const { values: args } = parseArgs({
  options: {
    'source-url': { type: 'string', default: process.env.DATABASE_URL },
    'scratch-db': {
      type: 'string',
      default: `stead_restore_drill_${Date.now()}`,
    },
    docker: { type: 'string' },
    keep: { type: 'boolean', default: false },
    'skip-replay': { type: 'boolean', default: false },
  },
});

if (!args['source-url'])
  throw new Error('Pass --source-url or set DATABASE_URL.');
const scratchDb = args['scratch-db'];
if (!/^[a-z_][a-z0-9_]{0,62}$/.test(scratchDb))
  throw new Error('--scratch-db must be a lowercase Postgres identifier.');

// Prisma URLs carry Prisma-only parameters such as ?schema= that libpq
// tools reject; drop only those and keep libpq options such as sslmode.
const sourceUrl = args['source-url'];
const { url: source, schema } = libpqConnectionUrl(sourceUrl);
const sourceDb = decodeURIComponent(new URL(source).pathname.slice(1));
if (sourceDb === scratchDb)
  throw new Error('The scratch database must differ from the source.');
const urlFor = (database) => withDatabase(source, database);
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

const dumpPathFor = (name) =>
  args.docker ? `/tmp/${name}.dump` : join(tmpdir(), `${name}.dump`);
const removeDump = (path) =>
  args.docker ? run('rm', ['-f', path]) : rmSync(path, { force: true });
const dumpPath = dumpPathFor(scratchDb);

const apiDir = fileURLToPath(new URL('../api/', import.meta.url));
// Prisma reads ?schema= itself, so keep the original URL parameters.
const prismaUrl = (database) =>
  prismaConnectionUrl(sourceUrl, database, schema);

// Runs compiled API code against a scratch database and a drill ledger, with
// the API's own configuration validation (api/.env fills in secrets).
function runApi(nodeArgs, env) {
  const result = spawnSync(process.execPath, nodeArgs, {
    cwd: apiDir,
    encoding: 'utf8',
    env: { ...process.env, ...env, LOG_LEVEL: 'warn' },
  });
  if (result.status !== 0)
    throw new Error(
      `API command failed (${result.status ?? result.error?.message}): ${result.stderr.trim() || result.stdout.trim()}`,
    );
  const line = result.stdout
    .trim()
    .split('\n')
    .reverse()
    .find((candidate) => candidate.startsWith('{"'));
  return JSON.parse(line ?? 'null');
}

const DELETE_THROUGH_API = `
const { NestFactory } = require('@nestjs/core');
const { ReplayDeletionsModule } = require('./dist/src/deletion-ledger/replay-deletions.module.js');
const { AccountService } = require('./dist/src/account/account.service.js');
(async () => {
  const app = await NestFactory.createApplicationContext(ReplayDeletionsModule, { logger: false, abortOnError: false });
  try {
    const result = await app.get(AccountService).deleteAccount(process.env.DRILL_ACCOUNT_ID, { confirmation: 'DELETE' });
    console.log(JSON.stringify(result));
  } finally {
    await app.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
`;

/** Returns problems found; [] when the replay drill passes. */
function drillDeletionReplay() {
  if (
    !existsSync(
      join(apiDir, 'dist/src/deletion-ledger/replay-deletions.cli.js'),
    )
  )
    return [
      'Deletion replay drill needs `npm --prefix api run build` first (or pass --skip-replay).',
    ];
  const accountId = `restore-drill-${randomUUID()}`;
  const replayDb = `${scratchDb}_replay`;
  const replayDump = dumpPathFor(replayDb);
  const ledgerPath = join(tmpdir(), `${replayDb}-ledger.jsonl`);
  const env = { DELETION_LEDGER_PATH: ledgerPath };
  const userCount = (url) =>
    Number(
      psql(
        url,
        `select (select count(*) from "${schema}"."User" where id = ${literal(accountId)})
              + (select count(*) from "${schema}"."Goal" where "userId" = ${literal(accountId)})`,
      )[0],
    );
  let replayCreated = false;
  try {
    console.log('Drilling the deletion replay...');
    psql(
      scratchUrl,
      `insert into "${schema}"."User" (id, phone) values (${literal(accountId)}, ${literal(`+999${Date.now()}`)});
       insert into "${schema}"."Goal" (id, "userId", name, "amountTotalKobo", "dueDate", "isActive")
       values (${literal(randomUUID())}, ${literal(accountId)}, 'Restore drill', 100000, now() + interval '90 days', true)`,
    );
    const backupStartedAt = new Date().toISOString();
    run('pg_dump', [
      '--format=custom',
      `--schema=${schema}`,
      '--no-owner',
      '--file',
      replayDump,
      scratchUrl,
    ]);
    const deletion = runApi(['-e', DELETE_THROUGH_API], {
      ...env,
      DATABASE_URL: prismaUrl(scratchDb),
      DRILL_ACCOUNT_ID: accountId,
    });
    const problems = [];
    if (!deletion?.ok) problems.push('Deleting the drill account failed.');
    if (userCount(scratchUrl) !== 0)
      problems.push('The drill account survived its deletion.');

    psql(maintenanceUrl, `create database "${replayDb}"`);
    replayCreated = true;
    const replayUrl = urlFor(replayDb);
    run('pg_restore', [
      '--exit-on-error',
      '--no-owner',
      '--no-privileges',
      '--dbname',
      replayUrl,
      replayDump,
    ]);
    if (userCount(replayUrl) !== 2)
      problems.push('The restored backup lacks the drill account and goal.');

    const replay = () =>
      runApi(
        [
          'dist/src/deletion-ledger/replay-deletions.cli.js',
          '--since',
          backupStartedAt,
        ],
        { ...env, DATABASE_URL: prismaUrl(replayDb) },
      );
    const first = replay();
    if (!(first?.deleted >= 1))
      problems.push(`Replay deleted nothing: ${JSON.stringify(first)}`);
    if (userCount(replayUrl) !== 0)
      problems.push('The drill account is still present after replay.');
    const second = replay();
    if (second?.deleted !== 0)
      problems.push(
        `A second replay was not a no-op: ${JSON.stringify(second)}`,
      );
    console.log(
      `Deletion replay: account restored, then removed (first run ${JSON.stringify(first)}; second run ${JSON.stringify(second)}).`,
    );
    return problems;
  } finally {
    removeDump(replayDump);
    rmSync(ledgerPath, { force: true });
    if (replayCreated && !args.keep)
      psql(maintenanceUrl, `drop database if exists "${replayDb}"`);
  }
}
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
    source,
  ]);
  const sourceCounts = rowCounts(source);
  const sourceMigrations = migrations(source);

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
  if (!problems.length && !args['skip-replay'])
    problems.push(...drillDeletionReplay());
  const seconds = ((Date.now() - started) / 1_000).toFixed(1);
  if (problems.length) {
    console.error(
      `Drill FAILED after ${seconds} s:\n- ${problems.join('\n- ')}`,
    );
    process.exitCode = 1;
  } else {
    console.log(
      `Drill PASSED in ${seconds} s: ${sourceCounts.size} tables and all migrations match${args['skip-replay'] ? '' : ', and the deletion replay removed the restored drill account'}.`,
    );
  }
} finally {
  removeDump(dumpPath);
  if (created && !args.keep)
    psql(maintenanceUrl, `drop database if exists "${scratchDb}"`);
}
