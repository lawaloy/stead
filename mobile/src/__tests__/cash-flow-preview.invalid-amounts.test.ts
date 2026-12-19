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

const emptyPlan = {
  snapshot,
  today: '2027-02-01',
  purchase: '',
  bills: '',
  entries: [] as PlanEntry[],
};

describe('cash flow preview invalid amounts', () => {
  it('returns no preview when the plan has no purchase, bills, or dated entries', () => {
    expect(previewCashFlow(emptyPlan)).toBeNull();
    expect(previewCashFlow({ ...emptyPlan, purchase: '   ' })).toBeNull();
  });

  it('rejects a typed zero, negative, or malformed purchase before modeling spend', () => {
    expect(previewCashFlow({ ...emptyPlan, purchase: '0' })?.error).toMatch(
      /positive purchase price/,
    );
    expect(previewCashFlow({ ...emptyPlan, purchase: '-50' })?.error).toMatch(
      /positive purchase price/,
    );
    expect(
      previewCashFlow({ ...emptyPlan, purchase: '12.345' })?.error,
    ).toMatch(/positive purchase price/);
  });

  it('rejects a malformed bills field while still allowing a blank one', () => {
    expect(previewCashFlow({ ...emptyPlan, bills: 'abc' })?.error).toMatch(
      /valid amount for bills/,
    );
    expect(previewCashFlow({ ...emptyPlan, bills: '1.234' })?.error).toMatch(
      /valid amount for bills/,
    );
    expect(
      previewCashFlow({ ...emptyPlan, purchase: '10000', bills: '' }),
    ).toEqual({
      firstGap: undefined,
      lowest: 14_000_000,
      purchaseLimit: 15_000_000,
    });
  });

  it('names unnamed bills and income when an amount is missing', () => {
    expect(
      previewCashFlow({
        ...emptyPlan,
        entries: [{ kind: 'bill', name: '  ', date: '2027-02-02', naira: '' }],
      })?.error,
    ).toBe('Bill 1 needs a positive amount.');
    expect(
      previewCashFlow({
        ...emptyPlan,
        entries: [
          {
            kind: 'income',
            name: '',
            date: '2027-02-02',
            naira: 'not-a-naira',
          },
        ],
      })?.error,
    ).toBe('Income 1 needs a positive amount.');
  });
});
