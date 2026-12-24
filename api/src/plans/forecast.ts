import { PLAN_CALCULATION_VERSION } from './recurrence';
import type { PlanOccurrence } from './recurrence';

export type ForecastSnapshot = {
  goalName: string;
  goalDueOn: string;
  remainingObligationKobo: number;
  estimatedBalanceKobo: number;
  goalSavedKobo: number;
  goalTotalKobo: number;
};

export type ForecastDay = {
  date: string;
  costsKobo: number;
  incomeKobo: number;
  commitments: string[];
};

export type PlanForecast = {
  calculationVersion: string;
  today: string;
  horizonEnd: string;
  openingBalanceKobo: number;
  remainingObligationKobo: number;
  goalDueOn: string;
  occurrences: PlanOccurrence[];
  days: ForecastDay[];
  firstGap?: { date: string; names: string[]; amountKobo: number };
  lowestKobo: number;
  purchaseLimitKobo: number;
};

type CashDay = { costs: number; income: number; commitments: string[] };

const isCost = (kind: PlanOccurrence['kind']) => kind !== 'income';

export function forecastOpeningBalance(snapshot: {
  estimatedBalanceKobo: number;
  goalTotalKobo: number;
  remainingObligationKobo: number;
}) {
  const goalTotal = Math.max(0, snapshot.goalTotalKobo);
  const balance = snapshot.estimatedBalanceKobo;
  const safeToSpendKobo = Math.max(0, balance - goalTotal);
  const cashShortfallKobo = Math.max(0, goalTotal - balance);
  return safeToSpendKobo - cashShortfallKobo + snapshot.remainingObligationKobo;
}

export function forecastPlan({
  snapshot,
  today,
  horizonEnd,
  occurrences,
  purchaseKobo = 0,
  otherCostsKobo = 0,
}: {
  snapshot: ForecastSnapshot;
  today: string;
  horizonEnd: string;
  occurrences: PlanOccurrence[];
  purchaseKobo?: number;
  otherCostsKobo?: number;
}): PlanForecast | { error: string } {
  const days = new Map<string, CashDay>();
  const dayFor = (date: string) => {
    const day = days.get(date) ?? { costs: 0, income: 0, commitments: [] };
    days.set(date, day);
    return day;
  };

  if (snapshot.remainingObligationKobo > 0) {
    const due = snapshot.goalDueOn < today ? today : snapshot.goalDueOn;
    const goalDay = dayFor(due);
    goalDay.costs += snapshot.remainingObligationKobo;
    goalDay.commitments.push(snapshot.goalName);
  }

  const now = dayFor(today);
  now.costs += purchaseKobo + otherCostsKobo;
  if (purchaseKobo) now.commitments.push('purchase');
  if (otherCostsKobo) now.commitments.push('other bills');

  for (const occurrence of occurrences) {
    const date = occurrence.date < today ? today : occurrence.date;
    const day = dayFor(date);
    if (isCost(occurrence.kind)) {
      day.costs += occurrence.amountKobo;
      day.commitments.push(occurrence.name);
    } else {
      day.income += occurrence.amountKobo;
    }
  }

  let balance = forecastOpeningBalance(snapshot);
  const openingBalanceKobo = balance;
  let lowest = balance;
  let firstGap: PlanForecast['firstGap'];
  const timeline: ForecastDay[] = [];

  for (const [date, day] of [...days].sort(([a], [b]) => a.localeCompare(b))) {
    const beforePay = balance - day.costs;
    balance = beforePay + day.income;
    if (
      ![day.costs, day.income, beforePay, balance].every(Number.isSafeInteger)
    ) {
      return { error: 'These amounts are too large to compare.' };
    }
    lowest = Math.min(lowest, beforePay);
    if (!firstGap && beforePay < 0) {
      firstGap = { date, names: day.commitments, amountKobo: -beforePay };
    }
    timeline.push({
      date,
      costsKobo: day.costs,
      incomeKobo: day.income,
      commitments: day.commitments,
    });
  }

  return {
    calculationVersion: PLAN_CALCULATION_VERSION,
    today,
    horizonEnd,
    openingBalanceKobo,
    remainingObligationKobo: snapshot.remainingObligationKobo,
    goalDueOn: snapshot.goalDueOn,
    occurrences,
    days: timeline,
    firstGap,
    lowestKobo: lowest,
    purchaseLimitKobo: Math.max(0, lowest + purchaseKobo),
  };
}

export function gapChangeExplanation({
  previous,
  current,
  matchedNames,
}: {
  previous?: PlanForecast['firstGap'];
  current?: PlanForecast['firstGap'];
  matchedNames: string[];
}) {
  if (!matchedNames.length) return null;
  const matched = matchedNames.join(', ');
  if (previous && !current) {
    return `The first gap closed after matching ${matched} to recorded payments.`;
  }
  if (
    previous &&
    current &&
    (previous.date !== current.date ||
      previous.amountKobo !== current.amountKobo)
  ) {
    return `The first gap changed after matching ${matched} to recorded payments.`;
  }
  if (!previous && current) {
    return `A gap remains after matching ${matched} to recorded payments.`;
  }
  return `Matched ${matched} to recorded payments so those amounts are counted once.`;
}
