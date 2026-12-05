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
parallel. `DATABASE_URL` is the Prisma URL without its `?schema=` suffix.

```bash
pg_dump --format=custom --no-owner --file "stead-$(date -u +%Y%m%dT%H%M%SZ).dump" "$DATABASE_URL"
```

Copy the file to the backup location and delete the local copy. Dumps contain
customer phone numbers and financial history; treat them like the production
database.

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
4. Point `DATABASE_URL` at the restored database, restart the API, and
   confirm `/health/ready` reports `status: ok`.
5. Re-apply deletions. Any account deleted after the backup was taken is back
   in the restored database. The API hard-deletes accounts and keeps no record
   of them, so the deletion list must come from outside the database:
   `<<OWNER: source of deletion requests made since the backup, e.g. the support log>>`.
   Delete each of those accounts again before reopening the service.

## Restore Drill

`scripts/backup-restore-drill.mjs` proves a backup can be restored. It dumps
the source database, restores the dump into a new scratch database, and
fails unless every table's row count and every applied Prisma migration
match the source, and every migration in `api/prisma/migrations` is applied.
It then drops the scratch database and deletes the dump (pass `--keep` to
keep the scratch database for inspection). It only reads from the source.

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

| Date (UTC)  | Environment                           | Result                                                                                             | Run by      |
| ----------- | ------------------------------------- | -------------------------------------------------------------------------------------------------- | ----------- |
| 2026-12-05  | Local Docker Postgres 16 (`stead_db`) | Passed in 3.0 s: 14 tables (3,348 transactions from a load-test seed) and 24/24 migrations matched | Engineering |
| `<<OWNER>>` | Staging or production replica         | `<<OWNER: first hosted drill>>`                                                                    | `<<OWNER>>` |

</details>
