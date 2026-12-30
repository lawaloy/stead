# Project Status

<details open>
<summary><strong>Show or hide document contents</strong></summary>

Product priorities reviewed 27 December 2026. The [product overview](overview.md)
explains the longer-term goal.

[Active milestone](#active-product-milestone) · [Pilot blockers](#before-a-production-pilot) · [Capability matrix](#capability-matrix) · [Test coverage](#test-coverage-boundaries)

## Current product status

**Ready for discovery with fictional data. The production pilot is still
blocked.** Customers can check balances across accounts, import
supported statements, optionally track one active goal, save a plan of income,
essentials, repayments and extra goal entries, preview a decision and opt
into goal alerts. [Spending estimates](readiness-alerts.md#dashboard-estimates)
pause when balances need attention. Saved plan entries survive refresh.
What-if comparisons leave the saved plan unchanged. Recover applies a
selected change only after confirmation. Extra goals stay plan commitments.
Spending
guidance reserves unmatched saved commitments. A recorded payment can match
its planned entry once. Opted-in customers can receive forecast shortfall
and recovery alerts. Multiple simultaneous active `Goal` records are not
part of this release.

## Milestone Tracking

Choose the next customer feature from the product priorities below. Track
[release work](#before-a-production-pilot) separately. A release blocker can
prevent a pilot even when a feature has automated coverage.

### Active product milestone

**P0 — Verify that customers can trust the amount available today.**
Saving a plan and matching payments are implemented. Validate that people
can recognise an incorrect balance, an overdue payment and the first gap
after a change in pay. Use the [starting balance tasks](#starting-balance-acceptance-criteria)
and [discovery comparison](product-research.md#discovery-plan) before relying
on the guidance in a live pilot.

#### Product priorities in delivery order

| Priority | Customer outcome                            | Evidence needed to close the work                                                                                                                                                                  |
| -------- | ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P0       | Trust the balance and avoid double counting | Complete the unassisted tasks below. Check that a late, corrected or future payment leaves the right amount reserved and the customer can explain the change after reopening the app.              |
| P1       | Recover when plans change                   | Compare the first gap and any remaining shortfall after delaying or skipping a purchase. Observe whether people can choose a useful change after a missed or smaller salary.                       |
| P1       | Keep accounts current with less work        | Measure the work to recheck a closing balance. Prioritise statement formats from observed failures. Require consent, revocation, transfer matching and visible stale data before adding bank sync. |
| P2       | Ask questions about a plan                  | Test whether each answer can be traced to the inputs and calculation. Assess account and payment services separately.                                                                              |

The [delayed payday example](overview.md#a-delayed-payday) is replayed
across sessions in the
[saved-plan test](../mobile/src/__tests__/saved-plan-session.test.tsx).
Matched payments drop out of the forecast so the same amount is not counted twice.

### Customer discovery

Start the [two-week comparison](product-research.md#discovery-plan) before
the live pilot. It uses invented figures and needs no live SMS or customer
bank records. Establish whether customers can find a discrepancy, identify
the first payment at risk and explain a useful change more easily than with
their current method. Record results and contrary evidence in Product Research.

### Starting balance acceptance criteria

Use these tasks for the unassisted customer walkthrough. The checkboxes
track observed customer outcomes separately from the automated tests.

- [ ] A customer can confirm each included account's opening amount and
      cutoff date. An opening ₦40,000 plus ₦30,000 in and ₦10,000 out
      gives ₦60,000. Reopening the app preserves the amount and its source.
- [ ] Importing overlapping activity or recording an expense manually and
      then importing it does not silently count it twice. The customer can
      resolve an uncertain match and keep two genuinely separate payments.
- [ ] Moving ₦10,000 between two included accounts changes each account
      while leaving the combined total and external income unchanged.
      A missing side of the transfer is visible for review.
- [ ] Money assigned to a goal stays within the recorded total and is
      protected once. The customer can tell what remains unassigned.
- [ ] For incomplete activity, an outdated balance or a discrepancy with a
      supplied closing balance, show what needs checking. Let the customer
      correct it, recalculate the plan and verify the result after refresh.
      Withhold a confident spending figure while the discrepancy is unresolved.

The [capability matrix](#capability-matrix) links automated coverage.
Record where participants need help in [Product Research](product-research.md#discovery-plan).

### Enabling and release work

#### Before a production pilot

1. Validate OTP delivery and verification with the chosen live SMS provider on
   real Android and iOS devices.
2. Run physical-device acceptance for the simulator-covered authentication,
   goal, transaction, statement import, dashboard, session-restore, and logout
   journey, including TalkBack and VoiceOver. Also check plan entry, keyboard
   visibility, shortfall messages and refresh recovery on both platforms.
3. Validate session expiry/revocation behavior on physical devices and keep the
   rotation/revocation incident response runbooks current.
4. Complete the canonical
   [production observability gaps](observability.md#remaining-production-gaps).
   Establish deployment. Choose backup storage with 30-day expiry and run the
   [restore drill](backup-restore.md#restore-drill) there (it has passed only
   locally, including the deletion-ledger replay). Assign owners in [Production Alerts](production-alerts.md) and
   run its incident drill. Configure production support and enforce the
   documented privacy and deletion procedures. Set the API and mobile Sentry
   DSNs.
5. Choose the distribution channel, add Android and iOS signing credentials,
   and produce the pilot builds with the
   [release-build workflow](release-builds.md).
6. Run TalkBack and VoiceOver checks for the simulator-covered account/privacy
   and notification-preference flows on physical devices.

#### Controlled pilot

Start only after the release checks above pass. Compare recorded amounts
with the customer's own records after manual entry or
[statement import](transaction-file-import.md#pilot-walkthrough-checklist).
Ask the customer to explain the goal pace, available cash, omitted costs and
a decision they face this week. Check the result after an income change or
expense. Use the [pilot measures](product-research.md#pilot-measures) to
separate voluntary returns from prompted sessions.

### Later platform expansion

- Internal support tooling.
- Marketing website, web product, internal admin tools, and the service
  extractions described in the [Architecture Roadmap](architecture-roadmap.md).

## Capability Matrix

Read the evidence for each capability at four levels.

- **Implemented**: production code exists in this repository.
- **Exposed in mobile**: a user can reach the capability in the Expo app.
- **Automated coverage**: a repeatable automated test exercises the stated
  boundary.
- **Production-validated**: the capability has been exercised with its real
  external dependencies and target device/runtime.

| Capability                         | API                                                                                                                                                                                                                                                                                                                                                        | Mobile                                                                                                                                                                                                 | Current verification                                                                                                                                                                                                                         | Remaining work                                                                                                                                                                                  |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication countries           | Implemented                                                                                                                                                                                                                                                                                                                                                | Country selector with offline NG/US/GB fallback                                                                                                                                                        | API and mobile unit tests; generated response schema                                                                                                                                                                                         | Validate country configuration and copy for each launch market                                                                                                                                  |
| OTP request and verification       | Implemented with normalized phones, hashed OTPs, resend cooldown (a resend keeps the replaced code valid until its own expiry), attempt limits, idempotent request recovery, and access/refresh token issuance                                                                                                                                             | Implemented                                                                                                                                                                                            | API unit tests; PostgreSQL e2e for the dev provider; auth screen tests; live mobile API-client journey; manual Expo web flow; Android/iOS Maestro simulator journey                                                                          | Complete a live-provider pass on physical Android and iOS devices                                                                                                                               |
| Session persistence and logout     | Short-lived access JWTs, opaque rotating refresh tokens with family max age, device bind, and max 5 concurrent families; `/auth/refresh` and `/auth/logout` (family revoke or `allDevices`)                                                                                                                                                                | Dual-token SecureStore persistence, silent refresh+retry on 401, expiry feedback, best-effort logout revoke, and account “sign out of all devices”                                                     | API unit/e2e session specs; mobile token-store, API interceptor, AuthProvider dual-token and all-devices logout tests; live API-client and Android/iOS simulator restore/logout journeys                                                     | Validate expiry/revocation on physical devices, keep incident runbooks current, and tune `AUTH_REFRESH_MAX_FAMILIES_PER_USER` if product needs change                                           |
| OTP abuse controls                 | Per-phone, IP, and pseudonymous device limits implemented. A general API throttle returns `429` with `Retry-After` using `API_THROTTLE_LIMIT` and `API_THROTTLE_TTL_MS`.                                                                                                                                                                                   | Stable installation UUID is sent                                                                                                                                                                       | API unit and PostgreSQL e2e coverage for OTP limits and the general throttle                                                                                                                                                                 | Decide whether native attestation or an edge risk service is required                                                                                                                           |
| Auth and queue inspection          | Allowlisted API endpoints implemented                                                                                                                                                                                                                                                                                                                      | No operator UI                                                                                                                                                                                         | API unit and PostgreSQL e2e coverage                                                                                                                                                                                                         | Build an operations surface; assign owners and wire the documented [production alerts](production-alerts.md) into a monitor                                                                     |
| Goals                              | Create, read active/history, update, complete, and cancel implemented; replacement preserves prior state and the database enforces one active goal per user                                                                                                                                                                                                | Create, read, edit, intentionally replace, complete, cancel, and review history                                                                                                                        | API service/controller/DTO and schema-invariant tests; PostgreSQL lifecycle e2e; mobile form, API-client, contract-shape, screen journeys, and Android/iOS simulator journey                                                                 | Run physical-device TalkBack/VoiceOver acceptance                                                                                                                                               |
| Transactions                       | Create, list, update, and delete implemented                                                                                                                                                                                                                                                                                                               | Create, list, filter, edit, relink/unlink, and delete                                                                                                                                                  | API service/controller unit tests; PostgreSQL finance e2e; mobile API-client/presentation/screen tests; Android/iOS simulator correction and deletion journey                                                                                | Run physical-device TalkBack/VoiceOver; decide whether durable cold-start history or queued offline writes justify persistence and conflict-resolution complexity                               |
| Stability dashboard                | Protects the full active goal and unmatched saved commitments. Without an active goal, reserved goal cash is zero and spending guidance still subtracts unmatched commitments. Reports cash shortfall and readiness from account balances and recorded activity. Balance-reconciliation pause rules stay in place.                                         | Shows the tracked balance with or without a goal, a gentle set-a-goal prompt, and previews purchases, dated bills and expected pay. Pauses estimates on refresh failures or unresolved balance checks. | Scoring, service and controller tests, PostgreSQL finance e2e, live API recalculation, cash flow and screen tests. Simulator journeys cover dashboard refresh and the no-goal sign-in state.                                                 | Validate the model and alert wording with customers. Exercise plan entry on Android and iOS devices.                                                                                            |
| OTP notification queue             | Encrypted persisted jobs, leases, retry, and dead-letter behavior implemented                                                                                                                                                                                                                                                                              | Not directly user-facing                                                                                                                                                                               | Extensive unit tests and PostgreSQL e2e coverage                                                                                                                                                                                             | Move the serial in-process worker only when an independent deployment is justified                                                                                                              |
| SMS providers                      | Dev, Twilio, and Termii adapters implemented; provider requests share a bounded deadline (`SMS_PROVIDER_TIMEOUT_MS`); a 2xx answer without a message ID is recorded as unconfirmed, never retried, and counted in `/health/ready`                                                                                                                          | OTP UI is provider-agnostic                                                                                                                                                                            | Mocked provider and request-deadline unit tests; HTTP contract tests against a local stub of the documented Twilio and Termii formats, errors, timeouts, and malformed responses; unconfirmed-send unit and PostgreSQL e2e; dev-provider e2e | Live Twilio or Termii delivery has not been production-validated                                                                                                                                |
| Weekly readiness and risk alerts   | Opt-in preferences, timezone-aware weekly generation, material risk/recovery detection, forecast shortfall and recovery alerts, cooldown, encrypted queueing, and SMS delivery implemented                                                                                                                                                                 | Preference and schedule controls implemented with accessible retry and cached-choice fallback                                                                                                          | API rule/service/queue/consumer tests; generated request/response contracts; mobile API-client and resilience screen tests; Android/iOS simulator preference-save journey                                                                    | Validate templates and timing with customers; complete live-provider/native-device delivery validation                                                                                          |
| API/mobile contracts               | OpenAPI generation for mobile-consumed routes and shared HTTP headers implemented                                                                                                                                                                                                                                                                          | Generated types, Zod response validation, route builders, and header constants used                                                                                                                    | CI regeneration/drift check and schema/runtime contract tests                                                                                                                                                                                | Add every newly consumed route before mobile integration; inspection routes remain intentionally internal                                                                                       |
| Application observability          | Structured stdout logs (JSON required in production), validated levels, sensitive-key redaction, safe request logs, request-to-notification correlation, optional Sentry reporting of unhandled server errors and background task failures, and `/health` liveness and `/health/ready` readiness (database, queue, background-task heartbeats) implemented | Optional Sentry reporting with request IDs, allowlisted context, and PII scrubbing of manual and automatic events                                                                                      | Logger, error-reporter, background-reporting, health, and mobile unit tests; readiness PostgreSQL e2e; a real built-process log contract in the existing live API journey                                                                    | Complete the prioritized [production observability gaps](observability.md#remaining-production-gaps)                                                                                            |
| User profile and account lifecycle | Profile, append-only optional consent history, sanitized JSON export, transactional deletion recorded in an off-database deletion ledger that a restore replays, and a purge of abandoned sign-ups and unlinked auth events after `DATA_RETENTION_DAYS` implemented                                                                                        | Account/privacy screen with profile, consent, export/share, configured support, guarded permanent deletion, and cached-data fallback                                                                   | API unit and PostgreSQL e2e; generated contracts; mobile API-client and resilience screen journeys; Android/iOS simulator profile, consent, and deletion journey                                                                             | Configure and staff production support; validate native share/email behavior and configure 30-day backup expiry and durable deletion-ledger storage per [Backup and Restore](backup-restore.md) |
| Transaction statement import       | CSV preview, text-based PDF extraction in a bounded worker pool and idempotent import. Busy workers return `503` with `Retry-After`.                                                                                                                                                                                                                       | Native/web file picker, row selection, optional goal linking, retry handling and import results                                                                                                        | Parser, bank layout, contract, service and mobile tests, PostgreSQL ownership and deduplication e2e, Android/iOS simulator CSV and PDF journeys                                                                                              | Validate [supported layouts](transaction-file-import.md#supported-bank-layouts) on customers' devices. Direct bank connectivity remains open.                                                   |
| Starting balance reconciliation    | Saves opening and closing balances per account. Reconciles activity, transfer pairs, duplicates and goal allocations.                                                                                                                                                                                                                                      | Check balances, assign activity, correct discrepancies and review possible duplicates.                                                                                                                 | [Arithmetic](../api/src/balances/ledger.spec.ts), [PostgreSQL and ownership](../api/test/finance.e2e-spec.ts), [mobile review and correction](../mobile/src/__tests__/balances-screen.test.tsx)                                              | Observe the [five tasks](#starting-balance-acceptance-criteria) on customer devices.                                                                                                            |
| Saved plans                        | Persist one NGN plan per customer with recurring income, essentials, repayments and extra goal entries. Server forecast matches the mobile preview, excludes matched payments, and pauses when balances need attention. Recovery preview and apply endpoints model lost income and write chosen adjustments back to the saved plan or goal date.           | Reopen, add, edit and delete saved entries. Confirm or keep separate a suggested payment match. Recover models a shortfall and applies a chosen option. Try-a-plan scenario edits stay local.          | Recurrence, matching, forecast-parity, recovery, ownership, export/deletion unit tests; PostgreSQL plan e2e; mobile session replay of the delayed-payday example; live journey and Maestro plan/balances/matching coverage                   | Keep one active `Goal`; extra goals remain plan entries                                                                                                                                         |
| Multiple simultaneous goals        | One active goal per customer                                                                                                                                                                                                                                                                                                                               | Extra goal amounts can be saved as plan entries; the active Goal record is unchanged                                                                                                                   | Unit tests and a schema invariant test enforce the current rule                                                                                                                                                                              | Keep extra goals as plan commitments unless a later product decision changes the one-active-goal rule                                                                                           |

## Test Coverage Boundaries

### Automated today

- API unit tests cover validation, auth, rate limits, telemetry, operator
  authorization, goals, transactions, dashboard scoring, notification queue
  behavior, SMS adapters, environment validation, and ownership scoping.
- PostgreSQL-backed API e2e tests cover the basic app/CORS boundary and the OTP
  pipeline: persistence, dev delivery, verification, device limits, inspection,
  retries, and dead-lettering. Finance e2e scenarios cover authenticated goal
  lifecycle rules, transaction create/list/filter/update/delete and ownership,
  and populated dashboard recalculation against the real Prisma/PostgreSQL
  boundary. [Plan integration tests](../api/test/plans.e2e-spec.ts) check
  payment corrections, future activity, expired schedules and late payment.
- Refresh rotation commits the predecessor claim, replacement, link, and access
  token signing in one transaction. Unit and PostgreSQL e2e scenarios cover
  concurrent use, family revocation on reuse, overlapping device/all-devices
  logout, and rollback after replacement insertion or signing fails. Rotation
  and revocation share a transaction-scoped user lock.
- Mobile unit tests cover phone/OTP helpers, auth feedback, environment and base
  URL selection, session and installation-ID storage, AuthProvider
  login/restore/logout and cache clearing, API-client behavior, session-scoped
  finance caches, transaction money/date/goal-link behavior, finance
  request/response parsing, generated contract shapes, and dependency
  compatibility safeguards.
- React Native transaction-screen tests cover create, list/filter, edit, delete
  confirmation, validation, cached activity during refresh failure, retry,
  disconnected-write feedback, and accessible roles, names, states, and live
  announcements.
- React Native goal-screen tests cover empty and populated states, lifecycle
  history, customer-friendly edit values, and confirmation gates for replacing
  or completing an active goal.
- React Native auth-screen tests cover phone validation, OTP request/verify,
  session handoff, accessible error announcements, and the missing-phone
  recovery path. Dashboard-screen tests cover accessible loading, empty,
  populated, refresh, explicit failed-read retry, and visible cached-data
  fallback after a failed refresh. Cash flow preview tests cover existing
  shortfalls, competing bills, delayed income, exact coverage, invalid input
  and failed refreshes.
- Account and notification-preference screen tests cover initial-load retry,
  mutation failure, and preserving usable cached information with an explicit
  stale-data warning and retry action when a background refresh fails.
- A separate CI job runs the actual mobile API client against a running NestJS
  API and PostgreSQL in a dedicated `e2e_mobile` schema. It covers dev OTP,
  no-goal spending guidance, goal setup, transaction create/edit/delete,
  dashboard recalculation, saved-plan matching, bearer restore, and
  unauthenticated access after local logout. See
  [Critical Mobile Journey](critical-mobile-journey.md).
- Android and iOS Maestro jobs install cached native builds and drive the app
  through dev-provider OTP, goal setup, transaction creation, amount/note
  correction, dashboard recalculation, and deletion against the running API
  and PostgreSQL. Both platforms also passed a [statement import journey](https://github.com/lawaloy/stead/actions/runs/47077447201)
  that selects a CSV in the system picker, confirms selected rows, reopens the
  file to check duplicates, then imports a PDF of the same statement plus one
  new debit, and verifies the goal balance after each import. PostgreSQL
  end-to-end tests cover overlapping CSV and PDF statements.
  Both platforms must reload the corrected data after a signed-in cold start
  and remain signed out after a logout and second cold
  start. Earlier native passes omitted editing and signed-in iOS restoration;
  the expanded flow's CI results provide evidence for those cases. The workflow
  reports on every PR and `main` push, runs native jobs for relevant paths, and
  supports explicit on-demand iOS validation from non-macOS development hosts.
- A second Maestro flow then signs the same account back in, saves notification
  preferences, profile, and optional consent, permanently deletes the account,
  and confirms the phone signs up again as a new account. The
  [balance recheck journey](critical-mobile-journey.md#native-ui-journey)
  checks that a matched bill reduces the balance exactly once. The system share
  sheet for data export is not driven natively.
- A manual release-build workflow produces an Android APK/AAB and an unsigned
  iOS archive with JavaScript source maps. Production Android builds require upload
  signing credentials. See [Release Builds](release-builds.md).
- Readiness-alert tests cover preference defaults and validation, timezone-aware
  weekly buckets, risk/recovery thresholds, cooldown, deduplicated encrypted
  queueing, generic SMS delivery, mobile response parsing, and accessible
  preference controls.
- CI checks API/mobile lint and builds, API unit/e2e tests, mobile typecheck/unit
  tests, the live mobile API-client journey, contract drift, dependency review,
  dependency audit, and CodeQL.
- Statement import tests cover the PDF worker limits (4 MiB, 20 pages, 500
  transactions, 15-second extraction), reader reuse, queueing, recycling, and
  busy `503` responses with `Retry-After`, and the Access Bank, GTBank, and Kuda layouts. See
  [Transaction File Import](transaction-file-import.md).
- PR labeling and first-contributor greetings run only for allowed
  pull-request events, and dependency preparation runs from `workflow_run`
  after verifying the bot-authored PR head. Workflow contract tests cover those
  rules. The iOS simulator build fails fast and retries stalled CocoaPods
  downloads instead of waiting for the job timeout.

### Remaining validation

- Physical-device acceptance remains separate from the passing Android/iOS
  simulator journeys, including carrier SMS, secure storage, background/restart
  behavior, TalkBack, and VoiceOver.
- There is no live Twilio or Termii integration test; the contract tests run
  against a local stub of the documented HTTP formats.
- There are no failover, broad accessibility-audit, or security-penetration
  suites. The [load and soak workflow](load-testing.md) runs a smoke profile
  in GitHub Actions against ephemeral PostgreSQL. A deployed-environment soak
  is still outstanding. CI enforces unit coverage thresholds for statements,
  branches, functions and lines of 91/90/93/92% for the API and 96/92/94/97%
  for mobile. See the tested commit for measured coverage. Transaction tests
  verify accessibility semantics. TalkBack and VoiceOver require device checks.

The recorded manual acceptance pass covers Expo web only. See
[Auth Hardening](auth-hardening.md#validation-record) for its exact scope.

## Keeping This Current

Update this file whenever a capability crosses one of the boundaries above.
When closing a gap, link the implementation and test in the pull request and
change only the claims that the new evidence supports.

</details>
