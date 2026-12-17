# Weekly Readiness and Risk Alerts

<details open>
<summary><strong>Show or hide document contents</strong></summary>

Stead can send opted-in customers weekly goal summaries and material
risk/recovery alerts by SMS. Both preference switches default to off. Saving
one preference does not implicitly enable the other.

## Dashboard estimates

The dashboard and alert evaluator use the same active goal and transaction
history. The tracked balance is money in minus money out through today’s UTC
calendar date. It includes goal-linked entries once. Missing transactions,
an incomplete statement or a missing opening balance can change the answer.
Check the recorded balance against the bank before relying on it.

- **Readiness** measures the share of the target assigned to the goal and
  still covered by tracked cash. Spending outside the goal can reduce this
  percentage. The original linked transaction history stays intact.
- **Required monthly pace** spreads the amount still to assign over the time
  left, using UTC dates and 30-day months. Once due, the dashboard shows
  the remaining amount directly.
- **Safe To Spend** shows only the tracked balance above the full target,
  before other bills. When the balance falls below the target, the dashboard
  shows zero and the cash shortfall. Unassigned cash can cover the target
  even when readiness is below 100%.
- **Try a plan** lets customers compare a purchase, unpaid bills and expected
  income on specific dates. See the [delayed payday example](overview.md#a-delayed-payday).
  Inputs stay on the device and change neither the ledger nor SMS alerts.
  Refresh clears the preview. If refresh fails, the app hides the spending
  estimate and preview until a successful refresh.

The preview keeps existing goal savings protected. It deducts the proposed
purchase and any amount set aside for other bills today. It reserves the
unfunded part of the goal on the due date, or today if overdue. Only income
explicitly entered in the preview affects the projection. On each UTC date,
bills come before income. The first shortfall remains visible even when a
later deposit would restore the balance. A smaller purchase must cover every
projected gap to be suggested.

The score gives up to 40 points for readiness, 30 for balance coverage of
the full target, 20 for monthly income relative to the required pace, and
10 for surplus relative to the target. A fully funded goal needs no further
income to earn the 20 points. A due or overdue goal with an outstanding
amount gets no credit for future income. Income never increases the spendable
amount. The rounded score is stable from 70, warning from 40, and critical
below 40. A cash shortfall on or after the due date caps the score at 69
to prevent a false recovery from rounding. A stable score alone does not
mean a purchase fits.

## Customer preferences

Authenticated customers read and update preferences through
`GET /alerts/preferences` and `PATCH /alerts/preferences`. The API returns safe
defaults before the first save:

- weekly summaries off;
- risk/recovery alerts off;
- SMS channel;
- Monday at 09:00 UTC.

The mobile preference screen allows each switch, weekday, local delivery hour,
and IANA time zone to be changed. Time zones and the 0–23 hour range are
validated by the API. SMS is the only channel in this release.

## Weekly summary rule

The evaluator uses the customer's IANA time zone. Once the selected local day
and hour has been reached, it queues one summary for that Sunday-based calendar
week. The persisted weekly key and the queue's unique deduplication key prevent
repeat delivery when the evaluator runs again or the process restarts.

The message includes goal name, readiness percentage, stability status and
score, and required monthly savings pace.

## Material risk and recovery rules

A risk alert is material when the current active goal is not stable and either:

- this is the first opted-in non-stable observation;
- status worsens from stable to warning/critical or warning to critical; or
- the stability score falls at least 15 points below the last notified score.

After a risk alert, further risk alerts are suppressed for 24 hours. A
suppressed observation does not replace the notified baseline, so a still-
material condition can be reported when the cooldown ends. Recovery is sent
when a previously notified warning or critical goal returns to stable.

The evaluator stores observed and notified state separately for each user and
goal. Every queued alert also has a unique event key, user ID, and goal ID for
deduplication and operational diagnosis. Phone numbers and message bodies are
encrypted at rest and redacted after terminal delivery, matching OTP queue
handling.

## Runtime and validation boundary

The modular-monolith scheduler evaluates enabled preferences once per minute
and prevents overlapping runs in one process. Delivery uses the existing queue
lease, retry, dead-letter, Twilio, Termii, and development-provider paths.

Automated tests cover rule thresholds, timezone scheduling, preference
validation, encrypted/deduplicated queueing, consumer delivery, generated API
contracts, and mobile controls. Real Twilio or Termii delivery on target Android
and iOS devices remains a production-validation step; automated provider mocks
do not establish that external sender configuration or carrier delivery works.

</details>
