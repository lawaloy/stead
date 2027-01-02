import type { PlanCadence, PlanEntryKind } from '@prisma/client';
import { addUtcDays, addUtcMonthsClamped } from './dates';

export const FORECAST_MIN_HORIZON_DAYS = 90;
export const PLAN_CALCULATION_VERSION = 'cash-flow-preview-v2';

export type RecurringPlanEntry = {
  id: string;
  kind: PlanEntryKind;
  name: string;
  amountKobo: number;
  startsOn: string;
  dueOn: string;
  cadence: PlanCadence;
  endsOn: string | null;
};

export type PlanOccurrence = {
  entryId: string;
  kind: PlanEntryKind;
  name: string;
  amountKobo: number;
  date: string;
  occurrenceOn: string;
  overdue: boolean;
};

export const forecastHorizonEnd = (
  today: string,
  goalDueOn?: string | null,
) => {
  const minimum = addUtcDays(today, FORECAST_MIN_HORIZON_DAYS);
  return goalDueOn && goalDueOn > minimum ? goalDueOn : minimum;
};

const withinEnd = (date: string, endsOn: string | null) =>
  !endsOn || date <= endsOn;

export function expandOccurrences(
  entry: RecurringPlanEntry,
  today: string,
  horizonEnd: string,
): PlanOccurrence[] {
  const occurrences: PlanOccurrence[] = [];
  const push = (date: string, overdue: boolean, occurrenceOn = date) => {
    occurrences.push({
      entryId: entry.id,
      kind: entry.kind,
      name: entry.name,
      amountKobo: entry.amountKobo,
      date,
      occurrenceOn,
      overdue,
    });
  };

  if (entry.cadence === 'one_off') {
    if (!withinEnd(entry.dueOn, entry.endsOn)) return occurrences;
    if (entry.dueOn < today) {
      if (entry.kind !== 'income') push(today, true, entry.dueOn);
      return occurrences;
    }
    if (entry.dueOn <= horizonEnd) push(entry.dueOn, false);
    return occurrences;
  }

  // Keep every unpaid cost on its original occurrence key, including
  // installments whose schedule has ended. Past pay is never assumed received.
  const first = entry.startsOn;
  let step = 0;
  let cursor = first;
  while (cursor <= horizonEnd && withinEnd(cursor, entry.endsOn)) {
    const overdue = cursor < today;
    if (!overdue || entry.kind !== 'income') {
      push(overdue ? today : cursor, overdue, cursor);
    }
    if (cursor === horizonEnd || cursor === entry.endsOn) break;
    const next =
      entry.cadence === 'biweekly'
        ? addUtcDays(cursor, 14)
        : addUtcMonthsClamped(first, ++step);
    if (next <= cursor) break;
    cursor = next;
  }
  return occurrences;
}
