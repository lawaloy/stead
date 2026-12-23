# Observability and Sensitive-Data Logging

<details open>
<summary><strong>Show or hide document contents</strong></summary>

This document defines Stead's application logging, request correlation, mobile
error reporting, and sensitive-data boundaries. Deployment-provider setup and
alert ownership remain production operations rather than repository secrets.

## API Logging Contract

The API writes structured logs to standard output. `LOG_FORMAT=json` is the
default and is required for deployed environments; startup rejects
`LOG_FORMAT=text` when `NODE_ENV=production`. Text logs remain available for
local readability. `LOG_LEVEL` accepts `debug`, `info`, `warn`,
or `error` and defaults to `info`.

Every HTTP response includes `x-request-id`. A safe client value is preserved;
otherwise the API generates one. The resolved request ID is used as both the
request's correlation ID and operation ID, so every request has one searchable
identifier rather than two unrelated values. Request logs contain the method,
sanitized route path, status, duration, request ID, and the stable
`http.request` operation name, but never resource UUIDs, the query string, or
request body. The same context is available to logs written during request
handling.

Queued notification jobs persist their originating correlation ID. Work that
starts outside a request receives a generated ID, and consumer logs restore
that context while delivering the job. This makes an API action traceable into
asynchronous SMS delivery without persisting a provider credential or message
body in logs.

Each readiness-scheduler evaluation and notification queue-poll cycle has a
generated, operation-name-prefixed ID because background work has no incoming
request ID. Logs carry both the stable operation name and unique ID. When a job
is claimed, delivery logs also carry the job's originating correlation ID.
Operation IDs are log context only and are deliberately excluded from metric
attributes.

The API records vendor-neutral OpenTelemetry counters and duration histograms
for HTTP requests, scheduler runs, notification polling and processing, and SMS
provider outcomes. Attribute values are bounded operational dimensions such as
route, status, notification type, provider, and outcome; customer, request,
operation, job, and message identifiers are never metric attributes. Durations
use seconds. A deployment must register an OpenTelemetry metrics SDK and
exporter to send these instruments to its selected monitoring destination.

## Sensitive-Data Boundary

Do not log access or refresh tokens, authorization headers, cookies, OTPs,
passwords, phone numbers, notification payloads, request/response bodies, or
provider credentials. The central API logger redacts known sensitive object
keys as defense in depth, but it cannot safely redact arbitrary interpolated
strings. Pass an event name plus structured, non-sensitive metadata.

Direct `console` calls are rejected by linting in API and mobile production
code. Add observability through the central facilities instead.

## API Error Reporting

The API can report unexpected failures to Sentry without a vendor SDK. It is
disabled when `SENTRY_DSN` is empty: nothing is captured and no network request
is made. Startup rejects a malformed DSN. When enabled, a global exception
filter reports HTTP failures that produce a 5xx response, then returns Nest's
normal error response. Client errors are not reported.

Each event is posted to the DSN's envelope endpoint with a two-second deadline,
and delivery failures are ignored. It contains a fixed message, the error class
name, stack frames, and only the operation, request ID, route template, and
status code. Error messages, request and response bodies, headers, users,
phone numbers, OTPs, tokens, and transaction notes are never included.

```dotenv
SENTRY_DSN=https://public-key@host/project-id
SENTRY_ENVIRONMENT=production
SENTRY_RELEASE=stead-api@<version-or-commit>
```

The same reporter covers background work. A failed readiness-alert evaluation,
notification queue poll, or data-retention purge is reported with its
operation name and the fixed message "Background task failed". A notification
job is reported only when it is dead-lettered after its final attempt, with the
bounded job type (for example `otp.requested`) and `terminal: true`. Retries are
expected and stay in logs and metrics. Background events never include job,
user, or correlation IDs, phone numbers, OTPs, or message bodies.

## Mobile Error Reporting

The mobile app includes an optional Sentry integration. It is disabled when
`EXPO_PUBLIC_SENTRY_DSN` is empty. When enabled, Stead sends only allowlisted
operational context: area, operation, sanitized route, request ID, and status.
Default PII collection is disabled; request URLs, payloads, headers, cookies,
query strings, and breadcrumbs are removed before sending. Error messages and
names are replaced with fixed classifications while retaining stack frames,
and API error details are not attached. The same scrubbing applies to errors
the SDK captures automatically: exception messages and event messages are
redacted, non-identifier error types become `Error`, and extra context is
limited to the request ID, route, and status code.

Set these public runtime values for a release build:

```dotenv
EXPO_PUBLIC_SENTRY_DSN=https://public-key@host/project-id
EXPO_PUBLIC_APP_ENV=production
EXPO_PUBLIC_SENTRY_TRACES_SAMPLE_RATE=0
```

For native source-map upload, configure `SENTRY_ORG` and `SENTRY_PROJECT` in
the build environment and store `SENTRY_AUTH_TOKEN` as a protected EAS/CI
secret. Never use the `EXPO_PUBLIC_` prefix for the auth token.

## Verification and Operational Boundary

Unit tests cover logger redaction, correlation, mobile event scrubbing, API
error-report scrubbing and its disabled-without-DSN behavior, and request-ID
propagation. The existing live mobile/API journey starts the built
API as a real process and verifies that its JSON request log is parseable,
correlated, and free of probe secrets. Run the complete repository gate with
`npm run verify:full`.

Before production, operators must configure log and Sentry destinations,
retention, access controls, dashboards, alert thresholds, ownership, and an
incident-response drill. A repository test confirms emission contracts; it
does not prove a production dashboard or on-call route is working.

## Remaining Production Gaps

Treat this section as the canonical observability follow-up list. Product and
release documents should link here instead of copying it.

### Required before customer release

- Connect API logs and API and mobile Sentry events to production destinations
  with documented retention, access control, and ownership. The repository
  wiring is in place; it needs the production DSNs.
- Configure protected Sentry organization, project, and source-map credentials;
  set `SENTRY_RELEASE` for the API; and verify a controlled failure in Android
  and iOS release builds resolves to the original source.
- Implement the alerts in [Production Alerts and Runbooks](production-alerts.md)
  in the chosen monitoring tools. The API exposes every signal (`/health`,
  `/health/ready`, request logs, and OpenTelemetry instruments) and the document
  defines thresholds, escalation, and runbooks. Fill in its responder
  placeholders, then complete the incident-response drill that proves each
  alert reaches its owner.

### Follow-up instrumentation

- Add backend spans or an APM integration when the deployment platform is
  selected; the current request ID is correlation, not distributed tracing.

Structured-field redaction does not make arbitrary interpolated strings safe.
The logging policy and lint rule remain mandatory even after the production
destinations are configured.

</details>
