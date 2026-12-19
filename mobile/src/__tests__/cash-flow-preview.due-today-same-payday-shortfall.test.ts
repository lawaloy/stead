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

const salary: PlanEntry = {
  kind: 'income',
  date: '2027-02-01',
  name: 'Salary',
  naira: '50000',
};

const plan = {
  snapshot,
  today: '2027-02-01',
  purchase: '',
  bills: '',
  entries: [salary],
};

describe('cash flow preview remaining target due today with same-day payday', () => {
  it('keeps today as the first gap when same-day income cannot spend assigned savings', () => {
    // Distinct from remaining-target due today with a later payday
    // (salary two days after the due date), from payday ON a future due
    // date while today is earlier, from same-day payday covering a
    // purchase today while the target stays on a later due date, and
    // from overdue remaining-target shortfall (due < today). After
    // #979, starting cash is safeToSpend - cashShortfall +
    // remainingObligation so only unassigned cash (₦20,000) is
    // spendable. A remaining ₦50,000 target due today is charged on the
    // due date, and costs still apply before a same-day deposit clears.
    // ₦50,000 salary on 2027-02-01 arrives after that charge. Applying
    // income first, or treating due-today as already covered by payday,
    // would hide today's ₦30,000 School fees gap.
    expect(previewCashFlow(plan)).toEqual({
      firstGap: {
        date: '2027-02-01',
        names: ['School fees'],
        amount: 3_000_000,
      },
      lowest: -3_000_000,
      purchaseLimit: 0,
    });
  });
});
