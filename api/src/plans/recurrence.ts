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

const isCostKind = (kind: PlanEntryKind) => kind !== 'income';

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
      push(today, true, entry.dueOn);
      return occurrences;
    }
    if (entry.dueOn <= horizonEnd) push(entry.dueOn, false);
    return occurrences;
  }

  const first = entry.startsOn;
  if (entry.cadence === 'biweekly') {
    let cursor = first;
    let previous: string | null = null;
    while (cursor < today) {
      previous = cursor;
      cursor = addUtcDays(cursor, 14);
    }
    if (
      previous &&
      isCostKind(entry.kind) &&
      withinEnd(previous, entry.endsOn)
    ) {
      push(today, true, previous);
    }
    while (cursor <= horizonEnd && withinEnd(cursor, entry.endsOn)) {
      push(cursor, false);
      cursor = addUtcDays(cursor, 14);
    }
    return occurrences;
  }

  let step = 0;
  let cursor = first;
  let previous: string | null = null;
  while (cursor < today) {
    previous = cursor;
    step += 1;
    cursor = addUtcMonthsClamped(first, step);
  }
  if (previous && isCostKind(entry.kind) && withinEnd(previous, entry.endsOn)) {
    push(today, true, previous);
  }
  while (cursor <= horizonEnd && withinEnd(cursor, entry.endsOn)) {
    push(cursor, false);
    cursor = addUtcMonthsClamped(first, ++step);
  }
  return occurrences;
}
