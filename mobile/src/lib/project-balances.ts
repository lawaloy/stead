import type { PlanForecast } from '../contracts/generated/types.gen';

export type BalancePoint = {
  date: string;
  balanceKobo: number;
  incomeKobo: number;
  costsKobo: number;
  commitments: string[];
};

export const projectForecastBalances = (
  forecast: PlanForecast,
): BalancePoint[] => {
  let balance = forecast.openingBalanceKobo;
  const points: BalancePoint[] = [
    {
      date: forecast.today,
      balanceKobo: balance,
      incomeKobo: 0,
      costsKobo: 0,
      commitments: [],
    },
  ];
  for (const day of forecast.days) {
    const beforePay = balance - day.costsKobo;
    balance = beforePay + day.incomeKobo;
    points.push({
      date: day.date,
      balanceKobo: beforePay,
      incomeKobo: day.incomeKobo,
      costsKobo: day.costsKobo,
      commitments: day.commitments,
    });
  }
  return points;
};

export const nextPayday = (forecast: PlanForecast) =>
  forecast.occurrences
    .filter((occurrence) => occurrence.kind === 'income')
    .map((occurrence) => occurrence.date)
    .sort()[0];

export const horizonThroughPaydays = (
  forecast: PlanForecast,
  points: BalancePoint[],
) => {
  const paydays = forecast.occurrences
    .filter((occurrence) => occurrence.kind === 'income')
    .map((occurrence) => occurrence.date)
    .sort();
  const end = paydays[1] ?? paydays[0] ?? forecast.horizonEnd;
  return points.filter((point) => point.date <= end);
};

export const planState = (forecast: PlanForecast | null | undefined) => {
  if (!forecast) return 'paused' as const;
  if (forecast.firstGap || forecast.lowestKobo < 0) return 'short' as const;
  if (forecast.lowestKobo === 0) return 'tight' as const;
  return 'steady' as const;
};
