# Auth Hardening

<details open>
<summary><strong>Show or hide document contents</strong></summary>

## Goal

Move OTP authentication from "implemented in code" to "operationally usable"
for early environments.

## Current Validation Status

The API path is automated: PostgreSQL-backed e2e tests cover OTP persistence,
idempotent request and verification recovery, dev-provider delivery, retry,
and dead-letter behavior. Mobile schemas, rotating session storage, and expiry
feedback have unit coverage. The integrated Expo web path has passed against a
running local API, and native-impacting pull requests run the OTP-to-logout
journey on Android and iOS simulators. Live-provider delivery and
physical-device acceptance remain.

## P0: Local Expo Web Auth Acceptance Pass

This acceptance pass is complete for Expo web and did not require a paid SMS
provider.

- Start Postgres and apply current migrations to the development schema.
- Start the API with `SMS_PROVIDER=dev` and `DEV_EXPOSE_OTP=true`.
- Request an OTP from the mobile app and confirm the development hint is shown.
- Verify the OTP and land in the authenticated application flow.
- Confirm the persisted notification job reaches `sent` with provider `dev`,
  either through the allowlisted operator inspection endpoint or directly in
  the local database.
- Restart the app and confirm the authenticated session is restored.
- Exercise an unauthorized response and confirm the token is cleared and the
  app returns to the auth flow.
- Record the device/platform tested and any defects found.

Exit criterion: one repeatable mobile -> API -> notification job -> verify ->
authenticated session -> app restart pass, with no manual database edits.

`SMS_PROVIDER=dev` and `DEV_EXPOSE_OTP=true` remain development-only; startup
validation rejects them in production.

### Validation Record

Completed on 2026-08-05 using Expo web in Microsoft Edge against the local
NestJS API and PostgreSQL 16 container. No manual database edits were used.

- OTP request returned successfully and displayed the development OTP hint.
- The persisted `otp.requested` notification job reached `sent` with provider
  `dev` and a populated send timestamp.
- OTP verification returned successfully and routed to the authenticated
  dashboard.
- The JWT remained in platform storage and restored the authenticated session
  after a full page reload, the Expo web equivalent of an app restart.
- Replacing the stored JWT with an invalid token produced a protected API 401;
  the app cleared the token and returned to the login flow.
- The browser reported no uncaught page errors during the pass.

This historical record covers Expo web only. Native simulator coverage is now
provided separately by `native-ci`; it does not turn this record into a
physical-device or live-provider validation.

## P1: Abuse Controls and Operator Diagnostics

The mobile app now creates a random installation UUID and persists it with the
same platform-aware SecureStore/browser fallback strategy used for sessions. It
sends that value in `X-Stead-Device-Id`. The API validates the UUID, converts it
immediately to an HMAC using `AUTH_DEVICE_IDENTIFIER_SECRET`, and persists only
the keyed hash on auth events. Raw device IDs are neither stored nor returned.

The device signal is intentionally additive, not trusted identity: clients can
omit or rotate it, so phone and IP controls remain authoritative independent
limits. Device request and verify-failure windows make abuse from one honest
installation visible even when networks or target phone numbers change.

The allowlisted auth inspection endpoint now includes:

- event counts for the last 15 minutes, hour, and 24 hours;
- top repeated abuse dimensions for masked phones, IPs, and short device
  references;
- device-signal coverage for OTP requests; and
- the short device reference on recent events.

The notification inspection endpoint now reports retrying work, stale processing
locks, attempt failures and dead letters in the last 24 hours, the oldest pending
job, and the most recent failure. Inspection payloads continue to omit OTPs and
raw device IDs.

Operator workflow:

1. Compare the auth inspection windows to distinguish a current spike from a
   longer-running pattern, then identify whether a masked phone, network, or
   device reference is recurring.
2. Check notification queue health to distinguish abuse controls from delivery
   trouble. Start with stale processing, the oldest pending job, and the latest
   failure.
3. Correlate timestamps and pseudonymous references. OTP payloads and raw device
   identifiers are intentionally unavailable through inspection.

If self-declared installation IDs become insufficient against a stronger abuse
threat, platform attestation or a dedicated edge risk service is the next
control; expanding the authority of this header is not.

## Live SMS Provider Wiring

Provider wiring is complete; only the real-phone pass below remains.
`SMS_PROVIDER` selects `dev`, `twilio`, or `termii`. The local `.env.example`
and the test setups keep `dev`, and production rejects it. Twilio and Termii
use plain HTTPS requests through one shared transport, so no provider SDK is
installed. Credentials come only from the environment: `TWILIO_ACCOUNT_SID`,
`TWILIO_AUTH_TOKEN`, and `TWILIO_FROM` or `TWILIO_MESSAGING_SERVICE_SID`, or
`TERMII_API_KEY` and `TERMII_SENDER_ID` (optional `TERMII_CHANNEL`). Startup
fails with a named error when the selected live provider is missing any of
them.

Each provider request has an overall deadline, `SMS_PROVIDER_TIMEOUT_MS`
(default `10000`, 1–60 seconds). A provider that accepts the connection but
never answers fails that attempt, and the notification queue retries it with
backoff instead of blocking the serial worker. Mocked HTTPS tests cover
success, provider errors, and timeouts for both providers.

`api/src/sms/sms-provider.contract.spec.ts` runs both adapters over a real
socket against a local stub that speaks each provider's documented format:
Twilio's form-encoded Messages request with Basic auth and its
`{ code, message, more_info, status }` errors, and Termii's JSON
`/api/sms/send` body with `api_key` and its `message_id` response. It covers
success, provider errors, gateway error pages, a dropped connection, a provider
that never answers or stalls mid-response (`SMS_PROVIDER_TIMEOUT`), and a
malformed success body. A malformed 2xx body resolves unparsed rather than
failing, because the provider accepted the message and a retry could send a
duplicate OTP; the provider message ID is then unknown.

### Accepted but unconfirmed sends

When Twilio or Termii answers 2xx but the body is malformed or has no string
message ID (`sid` for Twilio, `message_id` for Termii), the notification job is
recorded with status `unconfirmed`, separate from `sent` and from the failure
states. It is terminal and never retried automatically, because the provider
may already have sent the SMS and a retry could deliver a duplicate OTP. Its
payload is redacted like any other terminal job, and `sentAt` records when the
provider accepted it. The dev provider never returns an ID and stays on `sent`.

Each unconfirmed send:

- increments `stead.sms.provider.unconfirmed.count` (attributes
  `sms.provider` and `notification.type`) and records the job metric with
  outcome `unconfirmed`;
- appears as `unconfirmedLast24Hours` on `/health/ready` and in notification
  inspection, and as `unconfirmed` in the inspection status summary, without
  degrading readiness;
- logs `Notification job accepted but unconfirmed` with the job ID, type,
  provider, and attempt only; and
- when `SENTRY_DSN` is set, reports a warning with the fixed message
  `SMS provider accepted without a message ID`, plus the operation, job type,
  and provider. The phone number, code, message body, and provider response are
  never included.

### Resend

A resend keeps the existing cooldown (`AUTH_OTP_RESEND_COOLDOWN_MS`, default
60 seconds), the hourly per-phone, per-IP, and per-device request limits, and
the verify-attempt limit. Codes are stored only as bcrypt hashes, and the
plaintext exists only in the encrypted notification payload until the job is
terminal, so a resend cannot repeat the active code without keeping plaintext
codes longer. Rather than weaken that storage, a resend issues a new code and
the code it replaces stays valid until its own original expiry:

- Verification accepts the newest live code and its immediate predecessor,
  never more than two. A code two resends old is rejected.
- A mismatch counts once, against the newest code. Reaching the attempt limit
  retires every live code, as before.
- A successful verification consumes every live code for the account.
- Once the replaced code expires, only the newest code is accepted. Once a
  code is consumed, a new request issues a fresh one.

So if the first SMS arrives late, or its send was unconfirmed and did go
through, the customer can still use it. Accepting two codes doubles the chance
of guessing within one attempt budget (at most 10 in 1,000,000 per request at
the default limit of 5 attempts), which the hourly request limits still bound.

### Deferred: delivery-status webhooks

Twilio status callbacks and Termii delivery reports can confirm or fail an
`unconfirmed` send. They are deferred until the first live provider is chosen,
because each needs a public callback URL and that provider's signature
verification.

## Deferred: Real-provider Validation

Real-provider validation remains blocked until a paid or verified sender setup
is available. Once available:

- Pick the first live provider for the target environment.
- Configure provider credentials outside source control.
- Run request OTP -> notification job -> provider delivery -> verify OTP with a
  real phone number.
- Confirm notification jobs move from `pending` to `sent` and retain provider
  metadata, and that the provider never leaves jobs `unconfirmed`.
- Verify invalid-code, expired-code, resend-cooldown, and attempt-lockout states
  against the provider-backed flow on a real device.
- Capture the operator playbook for diagnosing send failures and dead-letter
  jobs.

## Remaining Acceptance Criterion

- [ ] Complete a real-provider, real-device OTP pass when sender access is
      available.

## Session tokens and rotation

`POST /auth/verify-otp` requires a UUIDv4 `Idempotency-Key`. Mobile keeps one
key for a logical verification and uses it for bounded retries of network,
timeout, and server failures. The API consumes the OTP, records success,
creates the refresh session, and stores the encrypted response in one database
transaction. A retry with the same key and request receives the exact original
token response without creating a second session. Reusing a key with different
input, or after the ten-minute replay window, returns 409. The response is
encrypted at rest with `AUTH_OTP_VERIFICATION_ENCRYPTION_KEY`; this key must be
at least 32 characters and distinct from every other application secret.

Access JWTs are short-lived (default `JWT_EXPIRES_IN=15m`). Successful OTP
verify and `POST /auth/refresh` also return an opaque `refreshToken` (default
lifetime `AUTH_REFRESH_TOKEN_EXPIRES_IN=30d`). Only a SHA-256 hash of the refresh
token is stored.

Each refresh **rotates**: the presented token is revoked and replaced in the same
family. A single database transaction conditionally claims the still-live,
unexpired predecessor, inserts its replacement, links the predecessor to the
replacement, and signs the access JWT. Database or signing failures roll back
the rotation, leaving the original refresh token usable for retry.

Only one concurrent request can claim a refresh token. Presenting an
already-revoked refresh token, including losing a concurrent claim to another
rotation, is treated as reuse and revokes the entire family. That revocation is
committed separately so rejection cannot roll it back. Mobile shares one refresh
request across simultaneous protected-request failures to avoid accidental
reuse. PostgreSQL-backed tests cover concurrent rotation and rollback after
replacement-insertion and JWT-signing failures.

Rotation and refresh revocation acquire the same transaction-scoped PostgreSQL
advisory lock for the user. Device logout, all-devices logout, and family
revocation therefore wait for an in-flight rotation and revoke its committed
replacement before returning. Database regressions observe the actual lock wait
to cover both logout modes during rotation.

Refresh families also have an absolute max age (`AUTH_REFRESH_FAMILY_MAX_AGE`,
default `90d`) measured from `familyCreatedAt`. Refresh after that age revokes
the family and returns 401; the customer must OTP again.

When a device id is present at OTP verify, its HMAC is stored on the family as
`deviceHash`. Later refresh must present the same device (via
`X-Stead-Device-Id`). A mismatch or missing device when the family is bound
returns 401 **without** revoking the family, so other devices keep their own
sessions. Multiple concurrent devices are supported: each OTP verify on a new
device creates a separate family. Concurrent live families are capped
(`AUTH_REFRESH_MAX_FAMILIES_PER_USER`, default `5`). Re-OTP on the same device
replaces that device’s family; signing in on a sixth device revokes the oldest
family so the new session can be issued.

`POST /auth/logout` with a refresh token revokes that family only. Access-only
logout is idempotent and does **not** revoke other devices. Sending
`{ allDevices: true }` (with a valid access bearer and/or refresh token) revokes
every live refresh row for the user. Account deletion cascades refresh rows.

Operators responding to a stolen session can revoke remaining live refresh tokens
for a user ID in the database (`RefreshToken` where `userId` matches and
`revokedAt` is null), or the customer can use **Sign out of all devices** on the
account screen. Existing long-lived access JWTs issued before this change
remain valid until their natural expiry; new logins receive the rotating pair.

</details>
