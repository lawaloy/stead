# Postgres Backup and Restore

<details open>
<summary><strong>Show or hide document contents</strong></summary>

This runbook is host-agnostic. It needs only the standard PostgreSQL client
tools (`pg_dump`, `pg_restore`, `psql`) at the same major version as the
server, so it works with a managed database snapshot product, a self-hosted
server, or a container. No hosting provider has been chosen yet.

> **Fill in before launch.** Every `<<OWNER: …>>` marker is a placeholder.

## Policy

| Item                  | Requirement                                                                                                                                                                                                |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backup frequency      | At least daily logical dumps, or the host's automated snapshots plus point-in-time recovery: `<<OWNER: chosen mechanism>>`                                                                                 |
| Retention             | **Every backup expires within 30 days.** This is required by the deletion policy in [Account and Data Self-Service](account-data-self-service.md#deletion-and-retention): deleted data must not outlive it |
| Storage               | Encrypted at rest, in a location separate from the database host, readable only by operators: `<<OWNER: bucket or snapshot location>>`                                                                     |
| Use                   | Disaster recovery only. Never restore into a non-production environment for testing, analytics, or support lookups                                                                                         |
| Recovery point target | `<<OWNER: e.g. 24 hours>>`                                                                                                                                                                                 |
| Recovery time target  | `<<OWNER: e.g. 4 hours>>`                                                                                                                                                                                  |
| Drill cadence         | Run the drill below monthly and after every Postgres major-version change: `<<OWNER: drill owner>>`                                                                                                        |

Configure the expiry in the backup tool itself (snapshot retention setting or
bucket lifecycle rule). Do not rely on someone deleting old files by hand.

## Take a Backup

Use the custom format, which `pg_restore` can restore selectively and in
parallel. `DATABASE_URL` must be a URL that libpq accepts: if it is a Prisma
URL, remove only the Prisma-only parameters such as `?schema=` and keep libpq
options such as `sslmode`, `sslrootcert`, and `connect_timeout`. Dropping the
whole query string can drop TLS settings, and libpq then falls back to its
default `sslmode=prefer`, which allows a non-TLS connection.

```bash
pg_dump --format=custom --no-owner --file "stead-$(date -u +%Y%m%dT%H%M%SZ).dump" "$DATABASE_URL"
```

Copy the file to the backup location and delete the local copy. Dumps contain
customer phone numbers and financial history; treat them like the production
database. Record when the dump **started** (the UTC timestamp in the file name
above): the deletion replay after a restore needs it.

## Restore

1. Get approval from the engineering lead before any production restore
   (see [Production Alerts](production-alerts.md#database-unavailable)).
2. Restore into a **new** database, never over the live one:

   ```bash
   psql "$SERVER_URL/postgres" -c 'create database stead_restore'
   pg_restore --exit-on-error --no-owner --no-privileges --dbname "$SERVER_URL/stead_restore" stead-<timestamp>.dump
   ```

3. Verify the restore with the drill checks below (row counts and
   `_prisma_migrations`). Then run `npx prisma migrate deploy` from `api/`
   against the restored database so it matches the deployed code.
4. Re-apply deletions **before** reopening the service. Any account deleted
   after the backup was taken is back in the restored database. Run the
   replay from `api/` (after `npm run build`) with `DATABASE_URL` pointing at
   the restored database and `DELETION_LEDGER_PATH` at the production ledger:

   ```bash
   npm run deletions:replay -- --since 2026-12-07T03:00:00Z  # backup start time
   ```

   It prints `considered`, `deleted`, `alreadyGone`, and `unreadable` counts
   and is safe to run more than once. See [Deletion ledger](#deletion-ledger).

5. Point `DATABASE_URL` at the restored database, restart the API, and
   confirm `/health/ready` reports `status: ok`.

## Deletion ledger

Account deletion is immediate and complete in the database, so the database
itself cannot say which accounts a restore brought back. The API therefore
appends each customer deletion to a ledger **outside** the database:

- Each entry holds only the internal account ID and the deletion time. No
  phone number, name, or other personal data.
- The writer records UTC timestamps. When replaying older year-first dates
  such as `2026/12/01` or `2026.12.01 14:30:00`, a missing timezone means
  UTC. An explicit offset determines the instant on every restore host.
- The entry is written inside the deletion's database transaction, just
  before it commits. If the ledger write fails, the transaction rolls back
  and the customer gets a 503 asking them to retry, so a deletion is never
  completed without a record that a restore could silently undo. In the rare
  case that the entry is written but the commit then fails, the entry still
  stands for a confirmed deletion request, and a replay honours it.
- Entries expire after `DATA_RETENTION_DAYS` (default 30), matching backup
  retention, in the hourly retention job.
- The replay re-applies deletions through the API's own deletion path. It
  starts one hour before `--since`, to cover deletions that were in flight
  while the dump ran; accounts the backup already lacks are skipped, which is
  also what makes a second run a no-op. It never adds ledger entries.

Storage: `DELETION_LEDGER_PATH` (default `var/deletion-ledger.jsonl` under
`api/`, git-ignored) is an append-only JSON Lines file, flushed to disk on
every write. Production requires an absolute path, and it must be on durable
storage that is not on the database host and not inside its backups, or a
disaster that takes the database can take the ledger too:
`<<OWNER: ledger volume or mount>>`. The file is for a single API instance.
Before running more than one instance, add the S3-compatible implementation
that the `DeletionLedger` interface in `api/src/deletion-ledger/` is shaped
for: one object per entry, a prefix listing for replay, and a bucket
lifecycle rule for expiry.

## Restore Drill

`scripts/backup-restore-drill.mjs` proves a backup can be restored. It dumps
the source database, restores the dump into a new scratch database, and
fails unless every table's row count and every applied Prisma migration
match the source, and every migration in `api/prisma/migrations` is applied.
It then drops the scratch database and deletes the dump (pass `--keep` to
keep the scratch database for inspection). It only reads from the source.

It then drills the deletion replay, entirely in scratch databases and a
temporary ledger file: it adds a drill account (with a goal) to the restored
copy, backs that copy up, deletes the account through the API's deletion
path, restores the second backup into another scratch database, checks the
account is back, runs `npm run deletions:replay`, and fails unless the
account and its goal are gone and a second replay deletes nothing. This part
needs `npm --prefix api run build` first and the API's required secrets in
the environment or `api/.env` (it uses the same configuration validation as
the API); `--skip-replay` skips it.

Pass the Prisma `DATABASE_URL` as it is, with `?schema=` and any TLS options.
For `psql`, `pg_dump`, and `pg_restore`, the drill removes only the
Prisma-only parameters (`schema`, `connection_limit`, `pool_timeout`,
`pgbouncer`, `socket_timeout`, `statement_cache_size`, `sslaccept`,
`sslidentity`, `max_connection_lifetime`, `max_idle_connection_lifetime`)
from the source, scratch, maintenance, and replay database URLs, and keeps
every libpq option unchanged. Prisma's `sslaccept=strict` becomes
`sslmode=verify-full` unless the URL sets `sslmode=disable`, and an existing
`verify-full` is kept. libpq cannot read Prisma's PKCS#12 `sslidentity`, so
for client certificates give libpq `sslcert` and `sslkey` instead. The
`DATABASE_URL` the drill gives the API and the deletion replay keeps all of
the original parameters.

```bash
# Client tools on PATH:
node scripts/backup-restore-drill.mjs --source-url "$DATABASE_URL"

# Tools inside a container (URLs resolve inside it), e.g. local Docker:
node scripts/backup-restore-drill.mjs --docker stead_db \
  --source-url "postgresql://stead:stead@localhost:5432/stead?schema=public"
```

Run it against a staging database, or against a production read replica when
the host provides one. On a busy primary, writes between the dump and the
count can cause a row-count mismatch; rerun it at a quiet time rather than
treating that as a backup failure.

### Drill record

| Date (UTC)  | Environment                                                   | Result                                                                                                                                                      | Run by      |
| ----------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| 2026-12-05  | Local Docker Postgres 16 (`stead_db`)                         | Passed in 3.0 s: 14 tables (3,348 transactions from a load-test seed) and 24/24 migrations matched                                                          | Engineering |
| 2026-12-07  | Local Docker Postgres 16 (`stead_db`), copy of the dev schema | Passed in 8.8 s: 14 tables and 25/25 migrations matched; the deletion replay removed the restored drill account (first run deleted 1, second run deleted 0) | Engineering |
| `<<OWNER>>` | Staging or production replica                                 | `<<OWNER: first hosted drill>>`                                                                                                                             | `<<OWNER>>` |

</details>
