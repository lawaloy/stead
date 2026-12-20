# Weekly Readiness and Risk Alerts

<details open>
<summary><strong>Show or hide document contents</strong></summary>

Stead can send opted-in customers weekly goal summaries and material
risk/recovery alerts by SMS. Both preference switches default to off. Saving
one preference does not implicitly enable the other.

## Dashboard estimates

### What do the numbers mean?

| On screen       | Question it answers                                                              | Limit                                                                                                                                                              |
| --------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tracked balance | How much has come in, less what has gone out, in my records through today (UTC)? | Stead starts the sum at zero. It does not fetch a live bank balance or read an opening balance from a statement.                                                   |
| Safe To Spend   | How much of that balance is left after reserving the full active goal now?       | The estimate excludes other unpaid bills and expected pay. It shows zero when the target exceeds the balance and reports the gap separately.                       |
| Try a plan      | If the dates and amounts I enter hold, which payment could fall short first?     | This temporary forecast only includes the active goal and the extra costs and income you enter. It cannot anticipate missing expenses or a later payday by itself. |

For example, the [delayed payday scenario](overview.md#a-delayed-payday)
starts with ₦240,000 tracked and a ₦90,000 goal. **Safe To Spend shows
₦150,000 before other bills.** Include ₦70,000 of essentials, a ₦50,000
purchase and a ₦50,000 loan payment in the preview. If pay arrives after
the loan falls due, **the loan is ₦20,000 short**. Changing the payday in
the preview leaves the ₦240,000 and ₦150,000 figures unchanged.

### Check the starting amount

Compare the tracked balance with the accounts you meant to include, using
the same cutoff date. For example, a statement starting with ₦40,000 and
showing ₦30,000 in and ₦10,000 out contributes only ₦20,000 of activity.
The account could hold ₦60,000. Check for earlier activity, missing spending
and entries recorded both manually and by [import](transaction-file-import.md#duplicate-behavior).
An unmatched transfer between your accounts can also distort the total.
Refreshing reloads Stead's records and cannot fill these gaps.

### How the forecast treats time

The preview protects savings already assigned to the goal and covered by
the tracked balance. It reserves the remaining target on the due date, or
today if overdue. Enter a proposed purchase and any immediate set-aside
today. Add each other unpaid bill once, on its due date. Leave out the
active goal and amounts already included in the tracked balance.

Only income entered in the preview counts as a future deposit. Bills come
before income on the same date. A later deposit cannot erase an earlier
gap. A suggested smaller purchase must cover every listed commitment.
When a gap appears, try removing the purchase to see whether the plan was
already short.

Preview entries stay on the device and clear on refresh. They never create
transactions, change the score or schedule SMS alerts. A failed refresh
hides the spending estimate and preview until a successful refresh.

### What the score and alerts use

The dashboard and alert evaluator use the recorded transactions and one
active goal. Each goal-linked transaction contributes to the balance once.

- **Readiness** measures the share of the target assigned to the goal and
  still covered by tracked cash. Spending outside the goal can reduce this
  percentage. The original linked transaction history stays intact.
- **Required monthly pace** spreads the amount still to assign over the time
  left, using UTC dates and 30-day months. Once due, the dashboard shows
  the remaining amount directly.
- **Cash coverage** includes unassigned cash. It can cover the full target
  even while readiness is below 100%.

The score gives up to 40 points for readiness, 30 for balance coverage of
the full target, 20 for monthly income relative to the required pace, and
10 for surplus relative to the target. A fully funded goal needs no further
income to earn the 20 points. A due or overdue goal with an outstanding
amount gets no credit for future income. The goal’s monthly income estimate
can affect the score without adding money to the tracked balance or forecast.
The rounded score is stable from 70, warning from 40, and critical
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
