# Account and Data Self-Service

<details open>
<summary><strong>Show or hide document contents</strong></summary>

Stead customers can manage a display name and optional consent choices, export
their data as portable JSON, contact the configured support address, and
permanently delete their account from the mobile app.

## Product Policy

- The phone number is the account identifier and remains read-only. Changing a
  phone number requires a separately designed re-verification flow.
- Product analytics and product-research contact are optional, independent,
  off by default, and can be granted or withdrawn at any time.
- Every changed consent choice is appended with its timestamp. Re-saving an
  unchanged choice does not create a misleading new consent event.
- Core processing needed to authenticate the customer and provide financial
  planning is not represented as optional consent.
- The JSON export is generated on demand and includes profile data, current
  consent choices and their history, goals, the saved plan and its entries,
  cash accounts with their latest balance inputs, transactions with account
  and transfer references, alert preferences, sanitized authentication
  activity, and notification delivery metadata. OTP values, encrypted message
  payloads, IP addresses, device hashes, and internal auth metadata are never
  exported.

## Deletion and Retention

Deleting an account requires entering the exact confirmation text `DELETE` and
then confirming the native destructive-action prompt. The API blocks claimed
notifications and removes notification jobs, authentication records, consent
history, transactions, saved plan entries, cash accounts, alert
state/preferences, goals, and the user in one database transaction. The client clears its token and all session-scoped cached
data only after the API confirms deletion.

Deletion is irreversible. A later OTP login with the same phone number creates
a new account and does not restore the old account's data. A provider message
already accepted for delivery cannot necessarily be recalled, but queued Stead
jobs are removed before account data deletion.

Confirmed deletion does not wait for a retention window. Records that have no
customer-initiated deletion path are purged by a scheduled API job instead.
About five minutes after startup and then hourly, the job removes:

- sign-ups that never verified an OTP, never stored a profile name, consent,
  goal, transaction, alert preference, or refresh session, and have had no
  auth activity for `DATA_RETENTION_DAYS` (default `30`), together with their
  OTP codes, auth events, and terminal notification jobs; and
- authentication events never linked to an account, such as rate-limited
  requests, once they are older than the same window.

A transaction-scoped PostgreSQL advisory lock lets only one API instance purge
at a time, and each account row is deleted only if it still holds no records
after its children are removed, so a sign-up that resumes during a purge keeps
its account. Logs report only the retention window and deleted-row counts.
Verified customers and their history are never removed by this job.

Production operators must configure backups to expire deleted customer data
within 30 days. Backups may be used only for disaster recovery, and deletions
made after a backup must be re-applied after any restore. Each deletion
appends the internal account ID and deletion time, and nothing else, to a
deletion ledger stored outside the database (`DELETION_LEDGER_PATH`), whose
entries expire after `DATA_RETENTION_DAYS`. If that write fails, the deletion
rolls back and the API returns 503 so the customer can retry; a deletion is
never completed without its record. `npm run deletions:replay -- --since
<backup time>` re-applies the recorded deletions after a restore. The
procedure and restore drill are in
[Postgres Backup and Restore](backup-restore.md#deletion-ledger). Redacted operational records
that contain no user ID, phone number, message content, or other customer
identifier may remain for aggregate reliability reporting.

## API Surface

- `GET /account` returns the profile and latest optional-consent choices.
- `PATCH /account/profile` updates or clears the display name.
- `PUT /account/consents` records changed optional-consent choices.
- `GET /account/export` returns the versioned JSON export.
- `DELETE /account` permanently deletes the account when the request body is
  `{ "confirmation": "DELETE" }`.

All routes require a bearer token. The OpenAPI contract in
[`contracts/openapi.yaml`](../contracts/openapi.yaml) is authoritative for
request and response shapes.

## Support Configuration

Set `EXPO_PUBLIC_SUPPORT_EMAIL` in the mobile build environment to show the
in-app support link. The app opens the device email client and does not collect
support content itself. Do not use a public issue tracker for customer data or
account requests.

## Verification Boundary

Automated API tests cover defaults, validation, consent history, sanitized
export, ownership, and database deletion. PostgreSQL e2e tests cover the
retention purge's 29- versus 31-day boundary, removal of every related record,
untouched verified and active customers, idempotency, and concurrent runs. Mobile tests cover profile and
consent changes, export sharing, the typed deletion gate, session clearing, and
navigation to sign-in. Production backup expiry, support staffing, native share
sheets, and platform email clients still require operational/native validation.

</details>
