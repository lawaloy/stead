# Load and Soak Testing

<details open>
<summary><strong>Show or hide document contents</strong></summary>

`scripts/load-test.mjs` is a dependency-free Node script that drives the API
the way the mobile app does. GitHub Actions runs a lightweight smoke profile
against an ephemeral Postgres and API, and `workflow_dispatch` can select
`smoke`, `load`, or `soak` with duration and user inputs. Local runs remain
available for machine-specific baselines.

## What It Exercises

Each virtual user:

1. Signs in with a unique Nigerian test number through `POST /auth/request-otp`
   and `POST /auth/verify-otp`, reading the development OTP the `dev` SMS
   adapter returns when `DEV_EXPOSE_OTP=true`.
2. Creates a goal.
3. Until the duration ends, repeats: create a transaction, list transactions,
   read the stability dashboard, preview and confirm a two-row CSV import,
   and upload the PDF statement fixture.
4. Deletes its account (skip with `--keep-accounts`, e.g. to seed data for the
   [restore drill](backup-restore.md#restore-drill)).

It prints per-endpoint request counts, throughput, p50/p95/p99, and maximum
latency, and exits non-zero on any failed request. PDF extraction deliberately
returns `503` with `Retry-After` when every reader is busy and its short wait
queue is full or timed out; those responses are reported as a separate
`import.pdf (503 busy)` row, not as failures.

## CI runs

The `load-test` workflow starts Postgres 16, migrates a `load_test` schema,
builds the API, and runs `scripts/load-test.mjs`. Pull requests that touch the
API or the load script run the smoke profile (2 users, 20 seconds). A weekly
schedule repeats that smoke run. Use **Actions → load-test → Run workflow** to
choose `smoke`, `load`, or `soak`, duration, and user count.

The job fails when any request fails, a virtual user crashes, or a non-busy
endpoint p95 exceeds 5,000 ms. Download the `load-test-summary` artifact for
`summary.json`, the console table, and the API log.

Raise `API_THROTTLE_LIMIT` and the OTP request limits on the API under test.
CI sets both high enough for the virtual-user loop.

## Run It

Never point it at production. It refuses non-loopback URLs unless
`--allow-remote` is passed, which is meant only for a disposable environment.

1. Migrate a scratch schema and build the API:

   ```bash
   cd api
   DATABASE_URL="postgresql://stead:stead@localhost:5432/stead?schema=load_test" npx prisma migrate deploy
   npm run build
   ```

2. Start it with the development SMS adapter and OTP request limits above the
   user count (the defaults allow 20 OTP requests per IP per hour), plus the
   same secrets the local journey uses (see `testEnvironment` in
   `scripts/local-workflow.mjs`):

   ```bash
   DATABASE_URL="postgresql://stead:stead@localhost:5432/stead?schema=load_test" \
   PORT=3100 NODE_ENV=test SMS_PROVIDER=dev DEV_EXPOSE_OTP=true \
   AUTH_OTP_REQUEST_LIMIT_PER_IP_PER_HOUR=100000 AUTH_OTP_REQUEST_LIMIT_PER_HOUR=100000 \
   JWT_SECRET=… NOTIFICATION_PAYLOAD_ENCRYPTION_KEY=… \
   AUTH_DEVICE_IDENTIFIER_SECRET=… AUTH_OTP_VERIFICATION_ENCRYPTION_KEY=… \
   node dist/src/main.js
   ```

3. Run a load test, then a soak:

   ```bash
   node scripts/load-test.mjs --base-url http://127.0.0.1:3100 --users 10 --duration 120
   node scripts/load-test.mjs --base-url http://127.0.0.1:3100 --users 5 --duration 600
   ```

   Watch `/health/ready` and the API process memory during the soak.

## Baseline

Recorded 2026-12-05 on a developer laptop (Intel Core Ultra 9 288V, 32 GB,
Windows), API built from `feat/pilot-hardening` with JSON info logging, and
Postgres 16 in local Docker. The load generator ran on the same machine, so
these are a regression reference, not a production capacity figure. Every
user sends requests back to back with no think time, far heavier than real
customers.

| Run                 | Requests | Throughput | Failed | API memory (working set) |
| ------------------- | -------- | ---------- | ------ | ------------------------ |
| 10 users, 120 s     | 35,272   | 293 req/s  | 0      | not sampled              |
| 5 users, 600 s soak | 70,592   | 118 req/s  | 0      | 418 MB → 471 MB          |

Latency in ms (p50 / p95 / p99):

| Endpoint                  | 10 users, 120 s | 5 users, 600 s soak |
| ------------------------- | --------------- | ------------------- |
| `auth.request-otp`        | 222 / 490 / 490 | 140 / 216 / 216     |
| `auth.verify-otp`         | 149 / 187 / 187 | 100 / 153 / 153     |
| `transactions.create`     | 29 / 57 / 69    | 17 / 74 / 112       |
| `transactions.list`       | 27 / 53 / 66    | 50 / 124 / 160      |
| `dashboard.stability`     | 29 / 56 / 69    | 22 / 79 / 118       |
| `import.preview`          | 27 / 54 / 68    | 14 / 72 / 115       |
| `import.confirm`          | 29 / 57 / 73    | 18 / 91 / 127       |
| `import.pdf` (processed)  | 229 / 278 / 327 | 248 / 318 / 359     |
| `import.pdf` (`503` busy) | 4,890 of 5,872  | 7,970 of 11,762     |

Observations:

- No request failed, and `/health/ready` stayed `ok` with an empty
  notification queue after the soak.
- PDF extraction was the throughput limit: two concurrent readers at about
  250 ms each capped it near 8 statements per second per API instance, and
  every other concurrent upload got `503`. See
  [PDF reader pool](#pdf-reader-pool) for the fix.
- In the soak, `transactions.list` latency grew as each test user reached
  roughly 7,000 transactions, far beyond a real account. Watch it if
  customers import long histories.
- Memory rose 53 MB over 10 minutes after the load run and did not show
  runaway growth; a longer soak against the deployed environment is still
  needed.

## PDF Reader Pool

Recorded 2026-12-07 on the same laptop (8 logical CPUs), API built from
`feat/pilot-hardening`, `load_test` schema, 10 users for 120 s.

**Root cause.** Profiling the extraction path showed that each upload
started a fresh worker thread, and that worker's cold start (thread, module
load, and pdf.js warm-up) took about 190 ms of a ~196 ms extraction. A warm
reader parses the same statement in about 6 ms. A hardcoded limit of two
such workers capped throughput near 8 to 10 statements per second, and
spawning workers on the main thread added up to 38 ms (p99) of event-loop
delay. Parsing itself was neither redundant nor run on the event loop.

Readers are long-lived worker threads. The API starts one at module
initialization. Each reader loads pdf.js and signals readiness before receiving
any statement. The 15 s parsing limit starts when the pool hands a ready reader
the PDF. A reader is replaced after 200 statements, a failure, or a parsing
timeout. A worker that spends 30 s starting up is retired.
`STATEMENT_PDF_CONCURRENCY` sets their count (default
`os.availableParallelism() - 1`, at least 1, leaving a core for the event
loop). Uploads waiting for a starting or busy reader wait up to
`STATEMENT_PDF_QUEUE_WAIT_MS` (default 2 s) in a queue of
`STATEMENT_PDF_QUEUE_LIMIT` (default four per reader), then get `503` with
`Retry-After`. The mobile client waits that long (capped at 10 s) and retries
up to twice. The 4 MiB, 20-page, 500-transaction, and output-size limits are
unchanged.

| 10 users, 120 s         | Before (2 workers, spawn per upload)      | After (7 reusable readers)  |
| ----------------------- | ----------------------------------------- | --------------------------- |
| Total throughput        | 254 req/s                                 | 283 req/s                   |
| `import.pdf` processed  | 1,094 (9.1/s), p50/p95/p99 207/242/261 ms | 5,669 (47.2/s), 25/53/84 ms |
| `import.pdf` `503` busy | 4,002 of 5,096 uploads                    | 0                           |
| `transactions.create`   | 34 / 59 / 73 ms                           | 31 / 74 / 100 ms            |
| `transactions.list`     | 30 / 57 / 70 ms                           | 29 / 73 / 96 ms             |
| `dashboard.stability`   | 34 / 60 / 72 ms                           | 35 / 80 / 107 ms            |
| `import.preview`        | 33 / 59 / 75 ms                           | 30 / 71 / 101 ms            |
| `import.confirm`        | 34 / 61 / 75 ms                           | 28 / 59 / 80 ms             |

Other endpoints are p50 / p95 / p99. Their medians held. Their tails grew by
roughly 15 to 35 ms because every user now gets a processed statement instead
of an immediate `503`, so the API serves about 11% more requests and 38
more real extractions per second on the same cores. In the After run, the 10
back-to-back users could not saturate the pool, so 47 statements per second
is a floor, not a ceiling. A 30-user, 60 s run reached 355 req/s with
`import.pdf` at 58.9/s (p50 52 ms), no `503`, and no failures; there every
endpoint slowed together (p50 57 to 91 ms) because the whole API was
saturated, not the readers. The API working set was 653 MB after that run:
each reader may use up to 96 MB of heap, so set `STATEMENT_PDF_CONCURRENCY`
lower on small instances.

</details>
