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
    readinessPct: 0,
    goalSavedKobo: 0,
    remainingObligationKobo: 9_000_000,
    estimatedBalanceKobo: 24_000_000,
    safeToSpendKobo: 15_000_000,
    cashShortfallKobo: 0,
    paceRequiredMonthlyKobo: 38_571_429,
    stabilityScore: 45,
    status: 'warning',
  },
};
const loan: PlanEntry = {
  kind: 'bill',
  date: '2027-02-16',
  name: 'Loan',
  naira: '50000',
};
const pay: PlanEntry = {
  kind: 'income',
  date: '2027-02-15',
  name: 'Salary',
  naira: '100000',
};
const plan = {
  snapshot,
  today: '2027-02-01',
  purchase: '50000',
  bills: '70000',
  entries: [loan, pay],
};

describe('cash flow preview', () => {
  it('models the delayed-pay example in the product overview without counting the salary estimate twice', () => {
    expect(previewCashFlow(plan)).toEqual({
      lowest: 3_000_000,
      purchaseLimit: 8_000_000,
      firstGap: undefined,
    });
    const delayed = {
      ...plan,
      entries: [{ ...pay, date: '2027-02-26' }, loan],
    };
    expect(previewCashFlow(delayed)).toEqual({
      lowest: -2_000_000,
      purchaseLimit: 3_000_000,
      firstGap: { date: loan.date, names: ['Loan'], amount: 2_000_000 },
    });
    expect(previewCashFlow({ ...delayed, purchase: '30000' })?.lowest).toBe(0);
    expect(previewCashFlow({ ...delayed, purchase: '' })?.lowest).toBe(
      3_000_000,
    );
  });

  it('groups same-day bills before pay and distinguishes the first gap from the largest', () => {
    const entries: PlanEntry[] = [
      { ...pay, date: loan.date, naira: '10000' },
      loan,
      { ...loan, name: 'Phone', naira: '5000' },
      { ...loan, name: 'Travel', date: '2027-02-17', naira: '30000' },
    ];
    expect(previewCashFlow({ ...plan, entries })).toEqual({
      firstGap: {
        date: loan.date,
        names: ['Loan', 'Phone'],
        amount: 2_500_000,
      },
      lowest: -4_500_000,
      purchaseLimit: 500_000,
    });
  });

  it('protects assigned savings before payday and counts the remaining target only once', () => {
    const funded = {
      ...snapshot,
      metrics: {
        ...snapshot.metrics,
        goalSavedKobo: 9_000_000,
        remainingObligationKobo: 0,
      },
    };
    const early = { ...loan, date: '2027-02-03' };
    const entries = [early, { ...pay, date: '2027-02-04' }];
    expect(
      previewCashFlow({ ...plan, snapshot: funded, entries })?.firstGap?.date,
    ).toBe(early.date);
    expect(previewCashFlow({ ...plan, entries })?.firstGap).toBeUndefined();
  });

  it('brings overdue targets into today and keeps a gap even if income arrives later', () => {
    const late = {
      ...snapshot,
      goal: { ...snapshot.goal, dueDate: '2027-01-31T12:00:00.000Z' },
    };
    expect(
      previewCashFlow({
        ...plan,
        snapshot: late,
        bills: '',
        purchase: '170000',
        entries: [pay],
      })?.firstGap,
    ).toEqual({
      date: plan.today,
      names: ['School fees', 'purchase'],
      amount: 2_000_000,
    });
  });

  it.each(['2027-02-29', '2027-01-31', ''])(
    'rejects a missing, invalid or past date %s',
    (date) => {
      expect(
        previewCashFlow({ ...plan, entries: [{ ...loan, date }] })?.error,
      ).toMatch(/YYYY-MM-DD/);
    },
  );
  it('rejects unsafe sums even when individual amounts are valid', () => {
    const entries = [{ ...pay, naira: '90071992547409.91' }, pay];
    expect(previewCashFlow({ ...plan, entries })?.error).toMatch(/too large/);
  });
});
