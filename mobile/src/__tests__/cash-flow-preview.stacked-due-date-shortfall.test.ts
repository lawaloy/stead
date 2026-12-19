import type { DashboardStabilityOkResponse } from '../contracts/generated/types.gen';
import { previewCashFlow, type PlanEntry } from '../lib/cash-flow-preview';

const snapshot: DashboardStabilityOkResponse = {
  ok: true,
  goal: {
    id: 'school',
    name: 'School fees',
    amountTotalKobo: 9_000_000,
    dueDate: '2027-02-08T12:00:00.000Z',
    monthlyIncomeKobo: 10_000_000,
  },
  metrics: {
    daysRemaining: 7,
    readinessPct: 44.4,
    goalSavedKobo: 4_000_000,
    remainingObligationKobo: 5_000_000,
    estimatedBalanceKobo: 6_000_000,
    safeToSpendKobo: 0,
    cashShortfallKobo: 3_000_000,
    paceRequiredMonthlyKobo: 21_428_572,
    stabilityScore: 28,
    status: 'critical',
  },
};

const salary: PlanEntry = {
  kind: 'income',
  date: '2027-02-09',
  name: 'Salary',
  naira: '50000',
};

const rent: PlanEntry = {
  kind: 'bill',
  date: '2027-02-08',
  name: 'Rent',
  naira: '10000',
};

const plan = {
  snapshot,
  today: '2027-02-01',
  purchase: '',
  bills: '',
  entries: [salary, rent],
};

describe('cash flow preview stacked bill on the remaining-target due date', () => {
  it('keeps a combined due-date gap instead of letting the next-day deposit hide either cost', () => {
    // Distinct from payday the day after the remaining-target due date
    // with no extra bill (only the ₦50,000 target gaps), from payday ON
    // the due date (same-day income still leaves a before-pay gap), from
    // payday the day before (deposit lands first, so the target is
    // covered), and from overdue remaining-target shortfall (charged
    // today). After #979, starting cash is safeToSpend - cashShortfall +
    // remainingObligation so only unassigned cash (₦20,000) is
    // spendable. The remaining ₦50,000 target and ₦10,000 rent both fall
    // due on 2027-02-08, the day before ₦50,000 salary. A later recovery
    // must not hide that earlier combined gap. Charging the bill on the
    // payday, or applying income before same-day costs, would understate
    // the due-date shortfall as the target alone.
    expect(previewCashFlow(plan)).toEqual({
      firstGap: {
        date: '2027-02-08',
        names: ['School fees', 'Rent'],
        amount: 4_000_000,
      },
      lowest: -4_000_000,
      purchaseLimit: 0,
    });
  });
});
