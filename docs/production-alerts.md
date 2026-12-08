# Production Alerts and Runbooks

<details open>
<summary><strong>Show or hide document contents</strong></summary>

This is the alerting contract for a production pilot. It is host-agnostic:
every signal below comes from an HTTP endpoint, a structured stdout log line,
or an OpenTelemetry instrument, so any uptime monitor, log platform, or
metrics backend can implement it. No hosting or monitoring vendor has been
chosen yet.

> **Fill in before launch.** Every `<<OWNER: …>>` marker is a placeholder.
> Replace each one with a named person or rota and a working contact route,
> then run the incident drill at the end of this document.

## Signals

| Signal                        | Source                                                                                                                                                       | Notes                                                                                              |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| API availability              | `GET /health` (liveness, no dependencies)                                                                                                                    | Always `200 {"status":"ok"}` while the process serves HTTP                                         |
| Database health               | `GET /health/ready` → `database.status`, `database.latencyMs`                                                                                                | `SELECT 1` with a 2-second timeout; the endpoint returns **503** only when this fails              |
| Queue depth                   | `/health/ready` → `notificationQueue.pending`, `retrying`                                                                                                    | Counts only                                                                                        |
| Oldest due job age            | `/health/ready` → `notificationQueue.oldestDueAgeSeconds`                                                                                                    | Jobs scheduled for a later retry are not counted as late                                           |
| Stuck jobs                    | `/health/ready` → `notificationQueue.staleProcessing`                                                                                                        | Jobs locked longer than the 5-minute lease                                                         |
| Retries and terminal failures | `/health/ready` → `attemptFailuresLast24Hours`, `deadLettersLast24Hours`; log `Notification job failed` with `terminal: true`                                | Dead-lettered jobs are also reported to Sentry when `SENTRY_DSN` is set                            |
| Scheduler health              | `/health/ready` → `backgroundTasks.<task>.status`, `secondsSinceSuccess`, `consecutiveFailures`                                                              | Tasks: `notifications.poll`, `alerts.scheduler`, `data.retention`                                  |
| SMS provider failures         | Metric `stead.sms.provider.request.count{stead.outcome="error"}`; log `Notification job failed` with `errorName`                                             | Retries are logged; only terminal failures page                                                    |
| Unconfirmed SMS sends         | `/health/ready` → `notificationQueue.unconfirmedLast24Hours`; metric `stead.sms.provider.unconfirmed.count`; log `Notification job accepted but unconfirmed` | Provider answered 2xx without a message ID; never retried; Sentry warning when `SENTRY_DSN` is set |
| Error rate                    | Log `HTTP request completed` with `statusCode`; metric `stead.http.server.request.count{stead.outcome="error"}`                                              | 5xx responses only                                                                                 |
| Latency                       | Log `HTTP request completed` field `durationMs`; histogram `stead.http.server.request.duration` (seconds)                                                    | Use p95 over 5 minutes                                                                             |

`/health/ready` is unauthenticated so any monitor can reach it. It returns
statuses, counts, and ages only: no identifiers, phone numbers, payloads, or
error text. It reuses a report for 5 seconds, so probing more often does not
add database load. Overall `status` is `ok`, `degraded` (queue or background
work needs attention, API still serving), or `unavailable` (database down,
HTTP 503). Background-task heartbeats are per process; with more than one API
instance, probe each instance or alert when any instance reports degraded.

The OpenTelemetry instruments need a metrics SDK and exporter registered by the
deployment. Until one is chosen, implement the error-rate and latency alerts
from the JSON request logs.

## Alerts

Thresholds are starting points for a pilot with low traffic. Revisit them after
two weeks of real data.

| Alert                       | Condition                                                                     | Severity                                        | Runbook                                         |
| --------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------- | ----------------------------------------------- |
| API down                    | `/health` fails or times out (10 s) for 2 consecutive 1-minute checks         | Page                                            | [API down](#api-down)                           |
| Database unavailable        | `/health/ready` returns 503 for 2 consecutive checks                          | Page                                            | [Database unavailable](#database-unavailable)   |
| Elevated 5xx rate           | 5xx responses > 5% of requests over 10 minutes, with at least 20 requests     | Page                                            | [Elevated errors](#elevated-errors-or-latency)  |
| Slow API                    | p95 `durationMs` > 2,000 ms over 10 minutes                                   | Ticket                                          | [Elevated errors](#elevated-errors-or-latency)  |
| OTP or alert delivery stuck | `oldestDueAgeSeconds` > 300 or `staleProcessing` > 0 for 2 consecutive checks | Page                                            | [Notification queue](#notification-queue-stuck) |
| Terminal SMS failures       | `deadLettersLast24Hours` increases, or any log with `terminal: true`          | Page                                            | [SMS provider failures](#sms-provider-failures) |
| SMS retries rising          | `attemptFailuresLast24Hours` > 20                                             | Ticket                                          | [SMS provider failures](#sms-provider-failures) |
| Unconfirmed SMS sends       | `unconfirmedLast24Hours` > 3                                                  | Ticket                                          | [SMS provider failures](#sms-provider-failures) |
| Background task stale       | any `backgroundTasks.<task>.status` is `degraded` for 2 consecutive checks    | Page for `notifications.poll`; ticket otherwise | [Background task stale](#background-task-stale) |

## Responders and escalation

| Role                          | Who                                       | Contact route                                                |
| ----------------------------- | ----------------------------------------- | ------------------------------------------------------------ |
| Primary on-call               | `<<OWNER: primary on-call name or rota>>` | `<<OWNER: paging route, e.g. phone or paging app>>`          |
| Secondary on-call             | `<<OWNER: secondary name>>`               | `<<OWNER: paging route>>`                                    |
| Engineering lead (escalation) | `<<OWNER: name>>`                         | `<<OWNER: phone>>`                                           |
| SMS provider account owner    | `<<OWNER: name>>`                         | `<<OWNER: provider support portal and account ID location>>` |
| Database or host owner        | `<<OWNER: name>>`                         | `<<OWNER: host console and support route>>`                  |
| Customer communications       | `<<OWNER: name>>`                         | `<<OWNER: support inbox or channel>>`                        |

Escalation: a page that is not acknowledged within 10 minutes goes to the
secondary; after 20 minutes, to the engineering lead. Any incident that stops
OTP sign-in for more than 30 minutes, or risks customer data, goes to the
engineering lead immediately and starts customer communications.

## Runbooks

Each runbook starts the same way: acknowledge the page, note the start time,
and open `GET /health/ready` to see which checks are failing. Never paste
phone numbers, OTPs, tokens, or notification payloads into incident notes.

### API down

1. Check whether the process is running and restarting on the host. Read the
   last startup logs: environment validation errors name the missing or invalid
   variable and stop the process.
2. If the last deploy introduced it, roll back to the previous release.
3. If the process is running but `/health` hangs, capture a heap or CPU profile
   if the host allows, then restart it.
4. Confirm `/health` and `/health/ready` recover, then file the follow-up.

### Database unavailable

1. Check the database host status page and connection limits. A full
   connection pool or exhausted disk is the usual cause.
2. Verify `DATABASE_URL` has not changed and that the network path is open.
3. If the database must be restored, follow
   [Postgres Backup and Restore](backup-restore.md#restore). Do not restore
   over the live database without the engineering lead.
4. After recovery, check `notificationQueue` for a backlog; the consumer
   drains it automatically.

### Elevated errors or latency

1. Search logs for `HTTP request completed` with `statusCode` ≥ 500 and group by
   `route`. Use `requestId` to find the matching Sentry event when
   `SENTRY_DSN` is set.
2. Check `database.latencyMs`; slow queries usually show here first.
3. If a recent deploy correlates, roll back. Otherwise, follow the failing
   route's error class and stack in Sentry.

### Notification queue stuck

1. Check `backgroundTasks.notifications.poll`. If it is degraded, the consumer
   loop has stopped succeeding: see [Background task stale](#background-task-stale).
2. If `staleProcessing` > 0, a job lease expired, usually from a crash during
   delivery. The queue reclaims expired leases automatically; confirm the count
   falls within 5 minutes.
3. If `oldestDueAgeSeconds` keeps rising while the poll is healthy, the
   provider is slow or failing: see [SMS provider failures](#sms-provider-failures).
4. Operators can inspect recent jobs, with phone numbers masked, at the
   authenticated `GET /notifications/inspection`.

### SMS provider failures

1. Check the provider status page and account balance:
   `<<OWNER: provider status page URL>>`.
2. Search logs for `Notification job failed` and group by `errorName`.
   `SMS_PROVIDER_TIMEOUT` means requests are exceeding
   `SMS_PROVIDER_TIMEOUT_MS`; HTTP errors usually mean credentials, sender ID,
   or balance.
3. If credentials were rotated, update `TWILIO_*` or `TERMII_*` and restart.
4. Terminal (dead-letter) OTP jobs are not retried. Affected customers can
   request a new code once the provider recovers.
5. `unconfirmed` jobs mean the provider answered 2xx without a message ID, so
   delivery is unknown. They are not retried, to avoid duplicate OTPs. A rising
   count usually means a provider API change or a proxy or captive page in
   front of it: compare the raw response in the provider dashboard. A customer
   who did not get the code can resend; the earlier code stays valid until it
   expires (see [Auth Hardening](auth-hardening.md#resend)).

### Background task stale

1. Search logs for the task's failure line: `Notification poll failed`,
   `Readiness alert evaluation failed`, or `Data retention purge failed`, with
   `errorName`. Sentry receives the same failures, with stack frames, when
   `SENTRY_DSN` is set.
2. A database outage stalls every task; fix that first.
3. If one task keeps failing on its own, restart the instance to recover and
   file a defect with the error class and time window.

## Incident drill

Before launch, prove each page reaches its owner:

1. Point the uptime monitor at a staging API, stop the API, and confirm the
   **API down** page reaches the primary and escalates to the secondary when
   unacknowledged.
2. Stop the staging database and confirm **Database unavailable** fires and
   clears after restart.
3. Record the date, who received each page, and the time to acknowledge here:
   `<<OWNER: drill date, participants, and results>>`.

</details>
