import {
  type CashFlowSnapshot,
  previewCashFlow,
  type PlanEntry,
} from '../lib/cash-flow-preview';

const snapshot: CashFlowSnapshot = {
  ok: true,
  goal: {
    id: 'school',
    name: 'School fees',
    amountTotalKobo: 9_000_000,
    dueDate: '2027-02-01T12:00:00.000Z',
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

const plan = {
  snapshot,
  today: '2027-02-01',
  purchase: '10000',
  bills: '',
  entries: [] as PlanEntry[],
};

describe('cash flow preview remaining target due today with a purchase today and no payday', () => {
  it('keeps a combined today gap when no later income can cover due-today plus purchase', () => {
    // Distinct from remaining-target due today with a purchase today
    // and same-day payday, from remaining-target due today with a
    // purchase today and later payday, from remaining-target due today
    // stacked with a purchase, same-day dated Rent bill, and no payday,
    // from remaining-target due today stacked with a same-day dated
    // Rent bill and no payday, and from a ₦25,000 purchase that exceeds
    // unassigned cash while the remaining target is still due later.
    // After #979, starting cash is safeToSpend - cashShortfall +
    // remainingObligation so only unassigned cash (₦20,000) is
    // spendable. A remaining ₦50,000 target due today is charged on the
    // due date (due = today), not postponed, and a ₦10,000 purchase
    // also falls today. There is no salary to recover. Injecting
    // monthlyIncomeKobo as an implicit payday, requiring a payday
    // before reporting a shortfall, treating due-today as a future
    // reservation, or charging only the target would hide the combined
    // ₦40,000 today gap or understate it as School fees alone.
    expect(previewCashFlow(plan)).toEqual({
      firstGap: {
        date: '2027-02-01',
        names: ['School fees', 'purchase'],
        amount: 4_000_000,
      },
      lowest: -4_000_000,
      purchaseLimit: 0,
    });
  });
});
