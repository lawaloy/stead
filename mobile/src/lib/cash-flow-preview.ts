import type { DashboardStabilityOkResponse } from '../contracts/generated/types.gen';
import {
  dateInputToIso,
  shiftDateInput,
  isoToDateInput,
  nairaInputToKobo,
  optionalNairaInputToKobo,
} from './transactions';

export type CashFlowSnapshot = Pick<
  DashboardStabilityOkResponse,
  'ok' | 'goal' | 'metrics'
>;

export type PlanEntry = {
  kind: 'bill' | 'income';
  name: string;
  date: string;
  naira: string;
};

export const occurrenceToPreviewEntry = (occurrence: {
  kind: 'income' | 'essential' | 'repayment' | 'goal';
  name: string;
  date: string;
  amountKobo: number;
}): PlanEntry => ({
  kind: occurrence.kind === 'income' ? 'income' : 'bill',
  name: occurrence.name,
  date: occurrence.date,
  naira: (() => {
    const whole = Math.trunc(occurrence.amountKobo / 100);
    const fraction = occurrence.amountKobo % 100;
    return fraction === 0
      ? String(whole)
      : `${whole}.${String(fraction).padStart(2, '0')}`;
  })(),
});

export type PreviewBalance = {
  goal: Pick<
    NonNullable<CashFlowSnapshot['goal']>,
    'name' | 'dueDate' | 'amountTotalKobo'
  > | null;
  metrics: Pick<
    CashFlowSnapshot['metrics'],
    'estimatedBalanceKobo' | 'remainingObligationKobo'
  >;
};

type Plan = {
  snapshot: PreviewBalance;
  today: string;
  purchase: string;
  bills: string;
  entries: PlanEntry[];
};

type CashDay = { costs: number; income: number; commitments: string[] };

export function previewCashFlow({
  snapshot,
  today,
  purchase,
  bills,
  entries,
}: Plan) {
  const { goal, metrics } = snapshot;
  const price = purchase.trim() ? nairaInputToKobo(purchase) : 0;
  const otherCosts = optionalNairaInputToKobo(bills);
  if (price === null) {
    return {
      error: 'Enter a positive purchase price with up to two decimal places.',
    };
  }
  if (otherCosts === null) {
    return { error: 'Enter a valid amount for bills or leave it blank.' };
  }
  if (!price && !otherCosts && !entries.length) return null;

  // The API reserves the whole target. For a dated plan, keep assigned
  // savings protected now and reserve only the missing part on the due date.
  const days = new Map<string, CashDay>();
  const dayFor = (date: string) => {
    const day = days.get(date) ?? { costs: 0, income: 0, commitments: [] };
    days.set(date, day);
    return day;
  };
  const due = goal ? isoToDateInput(goal.dueDate) : today;
  if (goal && metrics.remainingObligationKobo > 0) {
    const goalDay = dayFor(due < today ? today : due);
    goalDay.costs += metrics.remainingObligationKobo;
    goalDay.commitments.push(goal.name);
  }
  const now = dayFor(today);
  now.costs += price + (otherCosts ?? 0);
  if (price) now.commitments.push('purchase');
  if (otherCosts) now.commitments.push('other bills');

  for (const [index, entry] of entries.entries()) {
    const name =
      entry.name.trim() ||
      `${entry.kind === 'bill' ? 'Bill' : 'Income'} ${index + 1}`;
    const amount = nairaInputToKobo(entry.naira);
    if (amount === null) return { error: `${name} needs a positive amount.` };
    if (!dateInputToIso(entry.date) || entry.date < today) {
      return {
        error: `Choose today or a later date for ${name}.`,
      };
    }
    const day = dayFor(entry.date);
    if (entry.kind === 'income') day.income += amount;
    else {
      day.costs += amount;
      day.commitments.push(name);
    }
  }

  const goalTotal = Math.max(0, goal?.amountTotalKobo ?? 0);
  const recorded = metrics.estimatedBalanceKobo;
  const goalOnlySpend = Math.max(0, recorded - goalTotal);
  const goalShortfall = Math.max(0, goalTotal - recorded);
  let balance = goalOnlySpend - goalShortfall + metrics.remainingObligationKobo;
  let lowest = balance;
  let firstGap: { date: string; names: string[]; amount: number } | undefined;
  for (const [date, day] of [...days].sort(([a], [b]) => a.localeCompare(b))) {
    // A payment can fall due before a same-day deposit clears. A later
    // recovery must not hide a shortfall earlier in the plan.
    const beforePay = balance - day.costs;
    balance = beforePay + day.income;
    if (
      ![day.costs, day.income, beforePay, balance].every(Number.isSafeInteger)
    ) {
      return { error: 'These amounts are too large to compare.' };
    }
    lowest = Math.min(lowest, beforePay);
    if (!firstGap && beforePay < 0) {
      firstGap = { date, names: day.commitments, amount: -beforePay };
    }
  }
  return { firstGap, lowest, purchaseLimit: Math.max(0, lowest + price) };
}

// Run the same dated calculation for a delayed purchase. A deposit only
// becomes available to a proposed payment on the following UTC day.
export function comparePurchase(
  plan: Plan,
  result: ReturnType<typeof previewCashFlow>,
) {
  const price = nairaInputToKobo(plan.purchase);
  if (!result?.firstGap || !price) return null;
  const remainingGap = Math.max(0, -(result.lowest + price));
  if (remainingGap) return { remainingGap };
  const nextPay = plan.entries
    .filter((e) => e.kind === 'income')
    .map((e) => e.date)
    .sort()[0];
  if (!nextPay || nextPay === '9999-12-31') return { remainingGap };
  const date = shiftDateInput(nextPay, 1);
  const delayed = previewCashFlow({
    ...plan,
    purchase: '',
    entries: [
      ...plan.entries,
      { kind: 'bill', name: 'Purchase', naira: plan.purchase, date },
    ],
  });
  return {
    remainingGap,
    laterDate:
      delayed && !delayed.error && !delayed.firstGap ? date : undefined,
  };
}
