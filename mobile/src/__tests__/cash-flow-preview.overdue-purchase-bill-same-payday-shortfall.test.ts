import type { DashboardStabilityOkResponse } from '../contracts/generated/types.gen';
import { previewCashFlow, type PlanEntry } from '../lib/cash-flow-preview';

const snapshot: DashboardStabilityOkResponse = {
  ok: true,
  goal: {
    id: 'school',
    name: 'School fees',
    amountTotalKobo: 9_000_000,
    dueDate: '2027-01-31T12:00:00.000Z',
    monthlyIncomeKobo: 10_000_000,
  },
  metrics: {
    daysRemaining: 0,
    readinessPct: 44.4,
    goalSavedKobo: 4_000_000,
    remainingObligationKobo: 5_000_000,
    estimatedBalanceKobo: 6_000_000,
    safeToSpendKobo: 0,
    cashShortfallKobo: 3_000_000,
    paceRequiredMonthlyKobo: 5_000_000,
    stabilityScore: 28,
    status: 'critical',
  },
};

const salary: PlanEntry = {
  kind: 'income',
  date: '2027-02-01',
  name: 'Salary',
  naira: '50000',
};

const rent: PlanEntry = {
  kind: 'bill',
  date: '2027-02-01',
  name: 'Rent',
  naira: '10000',
};

const plan = {
  snapshot,
  today: '2027-02-01',
  purchase: '10000',
  bills: '',
  entries: [salary, rent],
};

describe('cash flow preview overdue remaining target with a purchase, same-day bill, and payday', () => {
  it('keeps a combined today gap when same-day income cannot cover overdue plus stacked costs', () => {
    // Distinct from overdue remaining-target plus purchase with a later
    // payday (no dated bill), from overdue remaining-target stacked with
    // a same-day dated Rent bill and payday (no purchase), from overdue
    // remaining-target stacked with a purchase, same-day dated Rent
    // bill, and later payday, and from remaining-target due today
    // stacked with a purchase, same-day dated Rent bill, and payday.
    // After #979, starting cash is safeToSpend - cashShortfall +
    // remainingObligation so only unassigned cash (₦20,000) is
    // spendable. An overdue remaining ₦50,000 target is charged today
    // (due < today), not left on 31 Jan, and a ₦10,000 purchase plus
    // ₦10,000 rent also fall today. Costs still apply before a same-day
    // ₦50,000 deposit clears. Leaving the overdue target on the past
    // due date, applying same-day income first, or charging only the
    // target plus one of the extras would hide the combined ₦50,000
    // today gap or understate it as School fees + purchase or School
    // fees + Rent.
    expect(previewCashFlow(plan)).toEqual({
      firstGap: {
        date: '2027-02-01',
        names: ['School fees', 'purchase', 'Rent'],
        amount: 5_000_000,
      },
      lowest: -5_000_000,
      purchaseLimit: 0,
    });
  });
});
