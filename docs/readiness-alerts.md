# Weekly Readiness and Risk Alerts

<details open>
<summary><strong>Show or hide document contents</strong></summary>

Stead can send opted-in customers weekly goal summaries and material
risk/recovery alerts by SMS. Both preference switches default to off. Saving
one preference does not implicitly enable the other.

## Dashboard estimates

### What do the numbers mean?

| On screen                     | Question it answers                                                                                    | Limit                                                                                                                                                                                                                                                                                              |
| ----------------------------- | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tracked balance               | How much is in the accounts I checked through today (UTC)?                                             | Each account starts from the opening amount you supply. Stead does not fetch live balances.                                                                                                                                                                                                        |
| Unassigned after goal savings | How much cash have I yet to assign to this goal?                                                       | Some of this cash may still be needed to reach the goal or pay bills.                                                                                                                                                                                                                              |
| You can spend                 | How much of that balance is left after reserving the full active goal and unmatched saved commitments? | Future pay is excluded. When no goal is active, reserved goal cash is zero and unmatched commitments still reduce the figure. A matched payment is already in the tracked balance, so that planned amount is not reserved again. The figure shows zero when commitments exceed the remaining cash. |
| Your plan                     | Which income, essentials, repayments and extra goals have I already committed?                         | Entries persist across sessions. Extra goals stay plan entries beside the one active `Goal`. Leave out the current active goal and anything already in the tracked balance.                                                                                                                        |
| Try a change                  | If the dates and amounts I enter hold, which payment could fall short first?                           | The preview starts from the saved plan. Scenario edits stay local and never change the saved entries. It cannot anticipate missing expenses by itself.                                                                                                                                             |

For example, the [delayed payday scenario](overview.md#a-delayed-payday)
starts with ₦240,000 tracked and a ₦90,000 goal. After saving ₦70,000 of
essentials and a ₦50,000 loan payment, **You can spend shows ₦30,000**.
A ₦50,000 purchase in the preview is still a scenario, not a saved
commitment. If pay arrives after the loan falls due, **the loan is
₦20,000 short**. Changing the payday in the preview leaves the ₦240,000
tracked balance unchanged. When the loan payment is recorded and matched,
the ₦50,000 leaves both the balance and the unpaid plan.

### Check the starting amount

1. Open **Check balances** from Activity. Give each account a nickname and
   enter the amount just before its first entry on the opening date (UTC).
   Record the closing amount from your own records and the date it covers.
   Keep the activity checkbox clear until all entries are in place.
2. Select the account when adding or [importing activity](transaction-file-import.md#duplicate-behavior).
   Edit older unassigned records in Activity to identify their account.
   Entries before the opening date are already reflected in the opening
   amount. Earlier goal assignments still count toward the goal.
3. For a transfer between included accounts, give the debit and credit
   the same unique reference. Use equal amounts in different accounts
   and leave goal linking off. Each side changes its own balance. A
   matched pair adds no income and leaves the combined total unchanged.
4. Review possible duplicates. Delete an extra entry in Activity or
   choose **Keep as separate payments** if both happened. Check each
   difference against your records. A positive difference means Stead
   calculated more than the closing balance you entered.
5. Once the activity is complete, check the box and save. Recheck each
   closing amount through today after changes and on a new UTC day.
   Use **Check [account] today** to enter just the current closing amount.
   The opening amount and date stay unchanged. Confirm coverage again only
   after checking the activity. Use the full account form to correct history.

For example, ₦40,000 at opening plus ₦30,000 received less ₦10,000 spent
leaves ₦60,000. Assigning ₦30,000 to a ₦35,000 goal leaves ₦30,000
unassigned and ₦25,000 above the full target. Neither the opening amount
nor the closing check is a transaction.

Until the accounts agree, the dashboard shows provisional goal progress,
pauses the spending figure and preview, and lists what to check. The API
returns zero for the withheld estimate and no confirmed date. The alert
evaluator defers new summaries and risk decisions. Matching amounts cannot
detect every missing or misclassified entry. Refreshing reloads your saved
records without fetching anything from a bank.

### How the forecast treats time

The preview protects savings already assigned to the goal and covered by
the tracked balance. It reserves the remaining target on the due date, or
today if overdue. Enter a proposed purchase and any immediate set-aside
today. Add each other unpaid bill once, on its due date. Leave out the
active goal and amounts already included in the tracked balance.

The saved forecast runs through the later of 90 days from today or the
goal due date. Every unmatched one-off, monthly or biweekly cost in that
window reduces the dashboard spending figure. Unpaid past costs remain due
today, even after a recurring series ends. Each keeps its original due date
so separate instalments can be settled individually. Expected pay that is
past due drops out. Record it when it arrives or update the expected date.

The preview uses dated income from the plan and your temporary changes.
Bills come before income on the same day. A later deposit cannot erase
an earlier gap. Delay the next payment by a week or remove it, then compare
a smaller purchase or skip the purchase altogether. A later purchase date
is offered only if buying the day after the next expected income covers
all listed commitments. The preview shows any gap left after cancelling.

Saved plan entries stay on the server and reopen after refresh. Try-a-plan
scenario edits stay on the device and never change the saved plan. A
recorded payment links automatically only when its exact amount,
direction and date window identify a unique pair. Ambiguous matches need
confirmation. If you skip or undo a match, Stead will ask before using
that payment for another instalment of the same entry.

A linked payment still covers a bill you reduce. Moving a one-off bill
keeps its link if the payment still qualifies on the new date. A short
payment, transfer, future payment, change of direction or date outside
the window breaks the link and restores the reservation. Income always
requires an exact amount. A match outside the current forecast stays if
the payment is still in today's tracked balance, so the same payment
cannot settle two instalments. The plan explains when a matched payment
changes the first gap.

Forecast and shortfall output pause when balances need attention.
Saved entries remain visible and editable. A failed
refresh hides the spending estimate and preview until a successful
refresh.

### What the score and alerts use

The dashboard spending figure reserves the active goal and unmatched
saved commitments. The stability score still uses recorded transactions
and one active goal. Each goal-linked transaction contributes to the
balance once. Forecast shortfall alerts use the saved plan after matching.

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

When risk alerts are enabled, Stead also watches the saved-plan forecast.
The first projected gap queues a shortfall alert that names the date,
amount and commitments at risk. When that gap later clears, a recovery
alert is queued. These forecast alerts pause while balances need
attention. They do not replace live SMS or physical-device validation.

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
