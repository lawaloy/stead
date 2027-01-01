# Critical Mobile Journey Verification

<details open>
<summary><strong>Show or hide document contents</strong></summary>

CI runs `mobile/integration/critical-journey.test.ts` against a running NestJS
API and PostgreSQL 16 in the dedicated `e2e_mobile` schema. The test uses the
mobile app's actual API client, generated response validators, request
interceptors, and bearer handling. It requests and verifies an OTP through the
development SMS provider, reads commitment-aware spending guidance before a
goal exists, creates an active goal, creates/edits/deletes linked
transactions and verifies dashboard recalculation. It compares two paydays
against the returned goal and balance, then restores bearer access and checks
that the preview left the tracked amounts unchanged. It then saves a plan
entry, records a matching payment, confirms the match, and checks dashboard
guidance again. It verifies that local logout causes an unauthenticated
request. It removes its
test account after the case, including when an assertion fails after OTP
verification. Each run uses a fresh installation ID so a failure before
verification cannot exhaust the device OTP limit on later reruns.

The companion React Native component tests cover the auth and dashboard
screens, while an AuthProvider test covers token persistence, restoration, and
session-cache clearing on logout. Existing goal and transaction screen tests
cover their form and management paths. These tests do not render the whole app
against the live API or drive native Android/iOS navigation. They do not
validate Twilio/Termii delivery, device secure storage, TalkBack, or VoiceOver.
Rotating refresh-token behavior and session-expiry feedback are automated
separately; live-provider and physical-device expiry/revocation acceptance
remain release checks.

Repeat the live client/API run from the repository root:

```bash
npm run test:journey:local
```

The command starts PostgreSQL, waits for readiness, applies migrations to the
dedicated `e2e_mobile` schema, supplies test-only secrets and the development
SMS provider, builds and starts the API, waits for its health endpoint, runs the
mobile test, and always stops the API process.

The test refuses any non-localhost URL. Never point the server at a development
`public` schema or a production database for this run. The local runner and CI
both supply the isolated settings and manage the API process automatically.

## Native UI journey

`mobile/.maestro/critical-native-journey.yaml` requires the installed Android and
iOS apps to complete OTP login, goal setup, transaction creation, amount/note
editing, and deletion. An income initially funds 20% of the goal; editing its
amount must update the dashboard to 30%. A signed-in process stop and launch
preserves app state and the iOS keychain, then requires the authenticated
dashboard, the 30% progress, and the corrected transaction to reload without
another OTP. After deletion, progress must return to 0%. Logout is followed by
a second process restart that must stay on the login screen. Both platforms
execute both restart checks; iOS restoration has no skip or login fallback.

Before logout, the runner supplies a synthetic debit/credit CSV in Android
Downloads or in Files under **On My iPhone → Pilot CSV**. On iOS, separate
simulator-only apps each publish one statement through their shared Documents
folders, **Pilot CSV** and **Pilot PDF**. Before Maestro starts, each helper
queries the file's version history during a coordinated read. An empty
history is valid for a new file. The runner compares the published file
and the helper's temporary copy with the original fixture. A stalled lookup
is bounded by the simulator preparation deadline.
The test selects each file once and waits for the Open
button or an app result. A visible file can still be copying into Stead.
Maestro waits for Files to present a
destination and the enabled file, then checks that the picker releases the
selection before waiting for the import preview. Selecting
just the salary raises goal progress from 0% to 10%. Picking the same file
again must mark the salary as already imported
and allow only groceries. Confirming that debit brings progress to 8%.
The journey then picks a two-page PDF containing the same salary and groceries
plus a transport debit. It must identify both duplicates and lower progress to
7% after the transport debit is confirmed. The runner removes both synthetic
files after each attempt.

An Android process crash stops the flow as soon as its new tombstone or
Java crash record is detected. The runner leaves the device crash buffer
intact and ignores earlier entries and other apps. On iOS, a timed-out
XCTest handler is recorded as a driver failure. Neither triggers a replay.

The runner then starts `mobile/.maestro/plan-balances-journey.yaml` as a
second Maestro process. It signs the same phone back in, opens Check balances,
saves a plan entry, records a matching expense, and requires the matched
payment plus dashboard spending guidance. A third process then starts
`mobile/.maestro/account-settings-journey.yaml`, so each flow keeps its own
time budget. It signs the same
phone back in and requires the journey goal, proving it reached the existing
account. It turns on both notification types, picks Friday delivery, and
requires the API-confirmed **Preferences saved** status. It sets a display name
and both optional consents, requiring **Profile saved** and **Consent choices
saved**. It then enters `DELETE`, confirms permanent deletion, and requires the
login screen. Signing in with the same phone afterwards must show a brand-new
account that still shows spending guidance and no goal, which proves the
server removed the old account. The
data export share sheet is not driven because system share sheets differ by OS
version; the API e2e suite covers the export contents.

After the new sign-in, [the balance recheck](../mobile/.maestro/planning-journey.yaml)
uses a fresh account so the earlier statement imports cannot affect the
result. It checks ₦1,400,000 against a ₦1,200,000 goal, reserves a ₦5,000
bill, and compares a ₦200,000 purchase with the ₦195,000 limit. Posting
the bill must pause guidance until the closing amount is confirmed at
₦1,395,000. The payment must match once and the spending figure must
still be ₦195,000. A failed assertion fails the journey.

The iOS launches specify an empty permission map. Stead needs no location
access for this journey. Maestro otherwise attempts to grant every permission
before launching the app, including a simulator location request that can
time out before sign-in. The simulator reset and cold-start checks still run.

It uses visible development OTP, so it does **not** require a
Twilio or Termii account. It requires a disposable API database schema and
`SMS_PROVIDER=dev`, `DEV_EXPOSE_OTP=true`; never use a real customer account or
production API. Android clears application state when the flow launches. The
iOS hosted job creates and starts a fresh simulator early, while the remaining
runner setup proceeds. A receipt tied to the current Actions run and simulator
allows the journey to reuse only that job-owned state without a second erase.
The receipt is consumed by the first attempt; repeated attempts receive a full
reset so prior application and keychain state cannot contaminate their evidence.
Local or pre-existing simulators still receive a full shutdown and erase before
Maestro starts XCTest. The runner then installs and preflights the app without
another state or keychain reset. This keeps the test isolated without
uninstalling the app underneath Maestro's live XCTest hierarchy server. The
journey uses a dedicated test phone supplied by
the runner. Each attempt gets a fresh database schema so a repeated run does
not inherit the previous account.

Native simulator jobs live in `.github/workflows/native-ci.yml`. Its `config`
job reports on every pull request and `main` push; Android Maestro runs
when the shared native path policy detects relevant mobile, API, contract, or CI
changes, and iOS runs the same complete journey. `Native Readiness` requires
both applicable platforms and fails rather than treating disabled iOS as
success. API and mobile test-only changes run their matching automated suites
without rebuilding or replaying an unchanged native application. Runtime API
or mobile code, contracts, dependencies, packaging, native tooling, and Maestro
flow changes remain native-impacting. Draft pull requests skip the expensive
native jobs; `Native Readiness`
still passes, and the jobs run when the PR is marked ready for review. The
suite also supports an explicit `workflow_dispatch`; there is no
separate nightly or release variant. Earlier successful runs covered a narrower flow: they did
not exercise transaction editing or signed-in iOS cold-start restoration.
Evidence for those cases must come from runs of the expanded flow. Dedicated `build-android`
jobs produce installable binaries (cached by native inputs) and
hand them to Maestro jobs as artifacts. iOS PR, `main`, and dispatch runs build
and test in one `native-ios` job so the workflow acquires a macOS runner once;
the same simulator `.app` cache still skips a full Xcode rebuild. The iOS
simulator build uses ad-hoc
signing with a bundle-scoped keychain group and checks the resulting signature
and embedded simulator entitlements in each architecture before publishing
the artifact. This enables SecureStore
persistence required by the signed-in cold-start check. Android cold-boots a
dedicated emulator from the checksum-locked SDK without snapshots; iOS miss
builds restore source mtimes and use inode-aware DerivedData
plus Pods caches. Metro transforms and the Maestro CLI are cached per platform.
Application cache keys include application sources, build recipes, lockfiles,
and a selected toolchain fingerprint. Test sources and operational workflow or
evidence settings do not invalidate an otherwise identical native app. Bump
`NATIVE_BUILD_CACHE_SCHEMA` in `.github/ci.env` when an incompatible recipe
change is not represented by those inputs.
Android CI also restores BuildKit dependency layers across hosted runners, but
always rebuilds the source and transferred-APK layers and verifies their image
identity. Both platform jobs retain journey evidence for three days when a
journey fails. Android simulator app artifacts are deleted when both journey
jobs succeed or are skipped, including after a later successful rerun, and are
kept for one day when a journey fails so Re-run failed jobs can download them.
iOS runs keep the built app in cache for the same rerun path. Cleanup still
deletes leftover `ios-simulator-app` artifacts from older split or sampled
runs.
A cancelled workflow does not run readiness cleanup: any simulator app already
uploaded expires automatically at its GitHub `expires_at`, one day after
upload. `native-artifact-cleanup.yml` deletes it sooner when the originating PR
or branch has closed, been deleted, or advanced beyond the cancelled commit.
It retains a cancelled run that still matches the current head so the app
remains available to a rerun. A successful rerun deletes it sooner.

If GitHub confirms it could not assign a hosted Mac, Native CI Follow-up
can requeue the unstarted iOS job once for the current same-repository
commit. This requires the explicit runner acquisition failure annotation,
no assigned runner or steps, and no other platform failure. The follow-up
does not retry test failures, manually cancelled runs, or stale commits.
Native Readiness still requires iOS to pass.

The iOS build embeds JavaScript so its journey runner does not install mobile
dependencies or run Metro alongside PostgreSQL, the API, Maestro, and the
simulator.
Pull requests also keep `mobile-api-journey` and unit coverage for the same
business journey. It does not prove physical device behavior, carrier SMS
delivery, TalkBack, or VoiceOver.

Local native commands now own the build, isolated database fixtures, API,
Metro, emulator port forwarding, and Maestro execution. Setup, commands,
repeat-run evidence, explicit local validation, and the remaining macOS boundary
are documented in
[Developer Automation](developer-automation.md#native-and-security-setup).
Native CI delegates to the same runner. Developers should produce local
evidence for their available platforms. Developers without a Mac can run
`npm run native -- remote-ios` from a clean committed checkout to validate the
exact commit on GitHub-hosted macOS and download its evidence.

## Journey authoring rules

- Treat Android and iOS as separate evidence boundaries. A shared flow should
  express the same customer outcome, while a platform-specific interaction is
  acceptable when the native drivers behave differently.
- Assert the exact UI value or completed state before advancing. A successful
  driver command does not prove that a controlled React Native input or render
  committed the intended result.
- Wait for observable completion after a write; do not repeat taps,
  submissions, or other business actions to hide timing problems. A retry is
  safe only when the operation is idempotent or the failure proves the action
  never began.
- Restrict automatic recovery to a specifically classified infrastructure
  failure, bound its attempts and backoff, and preserve the original evidence.
  Product assertions and unclassified failures fail immediately.
- Give every reusable Maestro flow its own valid config section, and extend the
  workflow contract checks whenever a native workaround becomes required
  behavior.

</details>
