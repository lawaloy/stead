# Product and System Overview

<details open>
<summary><strong>Show or hide document contents</strong></summary>

This document owns Stead's stable product framing and present system shape. It
does not track delivery progress; use [Project Status](project-status.md) for
current capabilities, evidence, priorities, and release gaps.

## Vision

Stead aims to help people stay financially stable across paydays,
large commitments and unexpected expenses. Someone earning a salary and
someone paid irregularly both need to know how far the money they have will
go and what to change when their plans slip.

**What can I spend today, what do I need to protect, and what happens if
something changes?**

The long-term goal is a plan that follows the customer across the accounts
they use. Every recommendation should show which transactions, dates and
assumptions led to it. Customers should be able to correct those inputs and
see the effect before committing money.

### Markets

Nigeria is the first pilot market. Test the core decisions with local
income patterns, annual rent, family commitments and naira statements.
The United States is the next planned expansion. Study monthly rent,
mortgages, cards, student and auto loans, data access and local requirements
with US customers before adapting the product. Further markets follow the
same discovery process. Country selection at sign-in alone does not imply
support for a country's currency, banks or financial products.

## Problem

An account balance can include money needed for transport this week, school
fees next month and rent later in the year. A late salary or medical expense
can force a choice between them. Even a household with enough income over a
month can run short on the day a payment is due.

Start with people who have a deadline approaching, money set aside and a
choice they can still change. A renter with a fixed salary may need to
decide how much to send home. A freelancer waiting for a client payment may
need to decide which expense can wait. A parent may need to know whether
school fees are covered before agreeing to a purchase.

Sometimes even cancelling the purchase leaves a gap. Stead should make
that visible so the customer can see how much is still missing and when.

## Product Strategy

Customers can already keep separate savings pots, limit spending, check a
purchase or track activity across banks. [Product Research](product-research.md#alternatives)
compares those options, including Delight, Spendek and ZenFi.

Our hypothesis is that people will return if they can quickly update one
assumption and see **which commitment is at risk, when the gap opens and
what change would close it**, even beyond the next payday. They must be
able to do this with money held where they already bank. Four outcomes
guide the product.

1. **Understand today.** Reconcile balances, income and spending across
   accounts. Show missing records and avoid counting transfers as new income.
2. **Plan ahead.** Set aside enough for essentials, debt payments, savings
   and larger obligations, accounting for when each payment falls due.
3. **Compare decisions.** Try a purchase, a change in rent, a delayed payday
   or a loss of income. Show how long cash lasts and what becomes unaffordable
   first.
4. **Recover.** Explain why the plan changed, compare realistic adjustments
   and confirm when the customer is back on track.

### A delayed payday

Suppose someone has ₦240,000 and expects ₦100,000 on the 15th. Their active
goal is ₦90,000 for school fees on the 8th. They need ₦70,000 for essentials
now and ₦50,000 for a loan payment on the 16th. They are considering a
₦50,000 purchase.

| What changes?                                         | Effect on the plan                                                |
| ----------------------------------------------------- | ----------------------------------------------------------------- |
| Pay arrives on the 15th                               | All listed payments fit. The lowest remaining balance is ₦30,000. |
| Pay arrives after the 16th                            | The loan payment falls ₦20,000 short on the 16th.                 |
| Pay is late and the purchase drops to ₦30,000         | The loan is covered with nothing to spare.                        |
| Pay is late and the purchase waits until after payday | ₦30,000 remains before payday.                                    |

Only the assumptions changed. See [Dashboard estimates](readiness-alerts.md#dashboard-estimates)
for how the temporary forecast differs from the recorded balance.

### Where we start

Annual rent gives us a deadline to study. The more frequent decision is
whether to change an expense or its timing while protecting that deadline.
Customers can [check balances across accounts](readiness-alerts.md#check-the-starting-amount)
using manual entries and statement imports. Once the figures agree, they
can save that plan and reopen it across sessions with one active goal.
Extra goals stay plan entries. Spending guidance reserves those saved
commitments, and a recorded payment can match its planned entry once.
Trying another scenario leaves the saved plan unchanged.
[Project Status](project-status.md#active-product-milestone) tracks the
work required to maintain a plan across pay cycles.

Customers retain control of their money at their banks. Future account or
payment services could help them carry out a plan they choose, provided the
financial consequences remain clear before they act.

## Current System Shape

Stead is currently a modular monolith with two primary applications:

- an Expo React Native mobile application as the customer surface; and
- a NestJS API backed by Prisma and PostgreSQL.

The API owns identity, accounts, goals, transactions, ingestion, scoring,
alerts, and persisted notification delivery. Twilio and Termii adapters isolate
external SMS delivery, while a development adapter supports local and automated
journeys.

`contracts/openapi.yaml` is authoritative for mobile-consumed API routes.
Generated API types and mobile types/Zod validators keep both sides aligned;
internal inspection routes remain operator-only.

## Current Boundaries

- **Identity and access:** authentication, sessions, account profile, consent,
  export, deletion, and auth telemetry.
- **Financial inputs:** obligation goals, transactions, goal contribution
  mapping, and file ingestion.
- **Planning and scoring:** readiness, required pace, safe-to-spend, stability
  score, and risk status.
- **Messaging:** customer preferences, notification jobs, provider abstraction,
  retry, cooldown, deduplication, and dead-letter state.

These boundaries are logical ownership boundaries inside one API deployment.
Future physical extraction is governed by the
[Architecture Roadmap](architecture-roadmap.md), not by this overview.

## Delivery Status

The repository contains a working core vertical slice, not a fully
production-validated financial product. [Project Status](project-status.md) is
the sole detailed source for:

- what is implemented and exposed to customers;
- what automated evidence exists;
- what has been validated in production-like conditions;
- the active customer-value milestone; and
- the remaining production-pilot blockers.

</details>
