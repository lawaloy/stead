# Load and Soak Testing

<details open>
<summary><strong>Show or hide document contents</strong></summary>

`scripts/load-test.mjs` is a dependency-free Node script that drives the API
the way the mobile app does. It is a manual tool, not a CI gate: results
depend on the machine, and a shared CI runner would make them noisy.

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
returns `503` when its two worker slots are busy; those responses are reported
as a separate `import.pdf (503 busy)` row, not as failures.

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
- PDF extraction is the throughput limit: two concurrent readers at about
  250 ms each cap it near 8 statements per second per API instance, and
  every other concurrent upload gets `503`. This is the designed protection,
  but scale instances or the reader limit if real upload concurrency
  approaches it.
- In the soak, `transactions.list` latency grew as each test user reached
  roughly 7,000 transactions, far beyond a real account. Watch it if
  customers import long histories.
- Memory rose 53 MB over 10 minutes after the load run and did not show
  runaway growth; a longer soak against the deployed environment is still
  needed.

</details>
