# Product and System Overview

<details open>
<summary><strong>Show or hide document contents</strong></summary>

This document owns Stead's stable product framing and present system shape. It
does not track delivery progress; use [Project Status](project-status.md) for
current capabilities, evidence, priorities, and release gaps.

## Vision

Stead aims to help people in Nigeria stay financially stable across paydays,
large commitments and unexpected expenses. Someone earning a salary and
someone paid irregularly both need to know how far the money they have will
go and what to change when their plans slip.

**What can I spend today, what do I need to protect, and what happens if
something changes?**

The long-term goal is a plan that follows the customer across the accounts
they use. Every recommendation should show which transactions, dates and
assumptions led to it. Customers should be able to correct those inputs and
see the effect before committing money.

## Problem

An account balance can include money needed for transport this week, school
fees next month and rent later in the year. A late salary or medical expense
can force a choice between them. Even a household with enough income over a
month can run short on the day a payment is due.

[EFInA’s 2026 Access to Financial Services survey](https://efina.org.ng/2026/10/09/a2f-2026-making-financial-inclusion-work-harder-for-nigerians/)
reported severe liquidity distress among 61% of Nigerian adults. For Stead,
the question to test is whether seeing a gap in advance gives customers time
to change a decision and protect their essentials.

## Product Strategy

[Delight](https://www.delightfinance.ai/faqs) lets people fund budgets in
its wallet. [ZenFi](https://www.usezenfi.com/) brings bank alerts and
statements together and identifies recurring payments. Customers already
have ways to organise spending and view activity across banks.

Stead’s opportunity is to help customers see **which commitment is at risk,
when the gap opens and which change would close it**. This is a hypothesis
to test with customers. The product should help them do four things.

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

If pay arrives after the 16th, the listed costs and purchase total ₦260,000.
The loan payment would be ₦20,000 short. Reducing the purchase to ₦30,000
would cover those costs with no buffer. Postponing it would leave ₦30,000.
The value of the forecast is seeing those choices while there is still time.

### Where we start

Annual rent is one way to test whether people find a long-term savings pace
and early warnings useful. The current app accepts any one active goal.
Customers can enter or import transactions, review progress and opt into
alerts. The [dashboard estimate](readiness-alerts.md#dashboard-estimates)
uses recorded cash. Customers can separately try scenarios like the delayed
payday above by entering expected income and bills. Those entries last only
for the preview. [Project Status](project-status.md#active-product-milestone)
tracks what remains to turn those experiments into an ongoing plan.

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
