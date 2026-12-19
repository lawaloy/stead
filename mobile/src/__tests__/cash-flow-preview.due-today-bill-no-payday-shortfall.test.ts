import type { DashboardStabilityOkResponse } from '../contracts/generated/types.gen';
import { previewCashFlow, type PlanEntry } from '../lib/cash-flow-preview';

const snapshot: DashboardStabilityOkResponse = {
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

const rent: PlanEntry = {
  kind: 'bill',
  date: '2027-02-01',
  name: 'Rent',
  naira: '10000',
};

const plan = {
  snapshot,
  today: '2027-02-01',
  purchase: '',
  bills: '',
  entries: [rent],
};

describe('cash flow preview remaining target due today with a same-day bill and no payday', () => {
  it('keeps a combined today gap when no later income can cover the stacked costs', () => {
    // Distinct from remaining-target due today stacked with a same-day
    // dated Rent bill and same-day payday, from remaining-target due
    // today stacked with a same-day dated Rent bill and later payday,
    // from remaining-target due today stacked with a purchase, same-day
    // dated Rent bill, and no payday, and from overdue remaining-target
    // stacked with a purchase, same-day dated Rent bill, and no payday.
    // After #979, starting cash is safeToSpend - cashShortfall +
    // remainingObligation so only unassigned cash (₦20,000) is
    // spendable. The remaining ₦50,000 target and ₦10,000 rent both
    // fall due today. There is no salary to recover. Injecting
    // monthlyIncomeKobo as an implicit payday, requiring a payday
    // before reporting a shortfall, treating due-today as a future
    // reservation, or charging only the target would hide the combined
    // ₦40,000 today gap or understate it as School fees alone.
    expect(previewCashFlow(plan)).toEqual({
      firstGap: {
        date: '2027-02-01',
        names: ['School fees', 'Rent'],
        amount: 4_000_000,
      },
      lowest: -4_000_000,
      purchaseLimit: 0,
    });
  });
});
