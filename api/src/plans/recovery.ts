import { addUtcDays } from './dates';
import {
  forecastPlan,
  type ForecastSnapshot,
  type PlanForecast,
} from './forecast';
import type { PlanOccurrence } from './recurrence';

export type RecoveryScenarioKind =
  'existing_shortfall' | 'missed_income' | 'reduced_income';

export type RecoveryScenario = {
  kind: RecoveryScenarioKind;
  planEntryId?: string;
  amountKobo?: number;
  purchaseKobo?: number;
};

export type RecoveryOptionKind =
  'trim' | 'pause' | 'reschedule' | 'purchase_limit' | 'shift_target';

export type RecoveryOption = {
  id: string;
  kind: RecoveryOptionKind;
  title: string;
  detail: string;
  planEntryId: string | null;
  amountKobo: number | null;
  dueOn: string | null;
  goalDueOn: string | null;
  purchaseLimitKobo: number | null;
  projectedGap: { date: string; names: string[]; amountKobo: number } | null;
};

const isAdjustable = (kind: PlanOccurrence['kind']) =>
  kind === 'essential' || kind === 'repayment' || kind === 'goal';

export function applyRecoveryScenario(
  occurrences: PlanOccurrence[],
  scenario: RecoveryScenario,
): PlanOccurrence[] | { error: string } {
  if (scenario.kind === 'existing_shortfall') return occurrences;
  if (!scenario.planEntryId) {
    return { error: 'Choose the income entry that changed.' };
  }
  const matches = occurrences.filter(
    (occurrence) =>
      occurrence.entryId === scenario.planEntryId &&
      occurrence.kind === 'income',
  );
  if (!matches.length) {
    return { error: 'That income entry is not in the saved plan.' };
  }
  if (scenario.kind === 'missed_income') {
    return occurrences.filter(
      (occurrence) => occurrence.entryId !== scenario.planEntryId,
    );
  }
  if (
    !Number.isSafeInteger(scenario.amountKobo) ||
    (scenario.amountKobo ?? 0) < 1
  ) {
    return { error: 'Enter the reduced paycheck as a positive amount.' };
  }
  return occurrences.map((occurrence) =>
    occurrence.entryId === scenario.planEntryId && occurrence.kind === 'income'
      ? { ...occurrence, amountKobo: scenario.amountKobo as number }
      : occurrence,
  );
}

const forecastOrError = (input: {
  snapshot: ForecastSnapshot;
  today: string;
  horizonEnd: string;
  occurrences: PlanOccurrence[];
  purchaseKobo?: number;
}) => {
  const forecast = forecastPlan(input);
  if ('error' in forecast) return forecast;
  return forecast;
};

const optionForecast = (
  base: {
    snapshot: ForecastSnapshot;
    today: string;
    horizonEnd: string;
    occurrences: PlanOccurrence[];
    purchaseKobo: number;
  },
  occurrences: PlanOccurrence[],
  snapshot = base.snapshot,
  purchaseKobo = base.purchaseKobo,
) =>
  forecastOrError({
    snapshot,
    today: base.today,
    horizonEnd: base.horizonEnd,
    occurrences,
    purchaseKobo,
  });

export function buildRecoveryPreview(input: {
  snapshot: ForecastSnapshot;
  today: string;
  horizonEnd: string;
  occurrences: PlanOccurrence[];
  scenario: RecoveryScenario;
  cadences?: { id: string; cadence: 'one_off' | 'biweekly' | 'monthly' }[];
}):
  | {
      baseline: PlanForecast;
      projected: PlanForecast;
      gap: PlanForecast['firstGap'] | null;
      options: RecoveryOption[];
    }
  | { error: string } {
  const purchaseKobo = input.scenario.purchaseKobo ?? 0;
  if (!Number.isSafeInteger(purchaseKobo) || purchaseKobo < 0) {
    return { error: 'Enter a valid purchase amount or leave it blank.' };
  }
  const baseline = forecastOrError({
    snapshot: input.snapshot,
    today: input.today,
    horizonEnd: input.horizonEnd,
    occurrences: input.occurrences,
  });
  if ('error' in baseline) return baseline;

  const modeled = applyRecoveryScenario(input.occurrences, input.scenario);
  if ('error' in modeled) return modeled;
  const projected = forecastOrError({
    snapshot: input.snapshot,
    today: input.today,
    horizonEnd: input.horizonEnd,
    occurrences: modeled,
    purchaseKobo,
  });
  if ('error' in projected) return projected;

  const gap = projected.firstGap ?? null;
  const options: RecoveryOption[] = [];
  const base = {
    snapshot: input.snapshot,
    today: input.today,
    horizonEnd: input.horizonEnd,
    occurrences: modeled,
    purchaseKobo,
  };

  const adjustable = modeled.filter((occurrence) =>
    isAdjustable(occurrence.kind),
  );
  const cadenceByEntryId = new Map(
    (input.cadences ?? []).map((entry) => [entry.id, entry.cadence]),
  );
  const trimmedEntries = new Set<string>();
  for (const occurrence of adjustable) {
    const trimmedAmount = Math.max(
      1,
      occurrence.amountKobo - (gap?.amountKobo ?? occurrence.amountKobo),
    );
    if (
      trimmedAmount < occurrence.amountKobo &&
      !trimmedEntries.has(occurrence.entryId)
    ) {
      trimmedEntries.add(occurrence.entryId);
      const next = modeled.map((item) =>
        item.entryId === occurrence.entryId
          ? { ...item, amountKobo: trimmedAmount }
          : item,
      );
      const forecast = optionForecast(base, next);
      if (!('error' in forecast)) {
        options.push({
          id: `trim:${occurrence.entryId}:${occurrence.occurrenceOn}`,
          kind: 'trim',
          title: `Trim ${occurrence.name}`,
          detail: `Lower this commitment to cover more of the gap.`,
          planEntryId: occurrence.entryId,
          amountKobo: trimmedAmount,
          dueOn: null,
          goalDueOn: null,
          purchaseLimitKobo: null,
          projectedGap: forecast.firstGap ?? null,
        });
      }
    }

    const paused = modeled.filter(
      (item) =>
        !(
          item.entryId === occurrence.entryId &&
          item.occurrenceOn >= occurrence.occurrenceOn
        ),
    );
    const pausedForecast = optionForecast(base, paused);
    if (!('error' in pausedForecast)) {
      options.push({
        id: `pause:${occurrence.entryId}:${occurrence.occurrenceOn}`,
        kind: 'pause',
        title: `Pause ${occurrence.name}`,
        detail: 'Stop this commitment from this date onward in the saved plan.',
        planEntryId: occurrence.entryId,
        amountKobo: null,
        dueOn: null,
        goalDueOn: null,
        purchaseLimitKobo: null,
        projectedGap: pausedForecast.firstGap ?? null,
      });
    }

    const later = addUtcDays(occurrence.date, 7);
    const cadence = cadenceByEntryId.get(occurrence.entryId);
    const seriesCount = modeled.filter(
      (item) => item.entryId === occurrence.entryId,
    ).length;
    const canReschedule =
      cadence === 'one_off' || (cadence === undefined && seriesCount === 1);
    if (canReschedule) {
      const rescheduled = modeled.map((item) =>
        item.entryId === occurrence.entryId &&
        item.occurrenceOn === occurrence.occurrenceOn
          ? { ...item, date: later, occurrenceOn: later }
          : item,
      );
      const rescheduledForecast = optionForecast(base, rescheduled);
      if (!('error' in rescheduledForecast)) {
        options.push({
          id: `reschedule:${occurrence.entryId}:${occurrence.occurrenceOn}`,
          kind: 'reschedule',
          title: `Reschedule ${occurrence.name}`,
          detail: `Move this commitment to ${later}.`,
          planEntryId: occurrence.entryId,
          amountKobo: null,
          dueOn: later,
          goalDueOn: null,
          purchaseLimitKobo: null,
          projectedGap: rescheduledForecast.firstGap ?? null,
        });
      }
    }
  }

  if (purchaseKobo > 0 || projected.purchaseLimitKobo >= 0) {
    const limited = optionForecast(base, modeled, input.snapshot, 0);
    if (!('error' in limited)) {
      options.push({
        id: 'purchase_limit',
        kind: 'purchase_limit',
        title: 'Keep today’s purchase within the limit',
        detail:
          projected.purchaseLimitKobo > 0
            ? `A purchase of up to that limit still fits the modeled plan.`
            : 'Skip the purchase until cash recovers.',
        planEntryId: null,
        amountKobo: null,
        dueOn: null,
        goalDueOn: null,
        purchaseLimitKobo: projected.purchaseLimitKobo,
        projectedGap: limited.firstGap ?? null,
      });
    }
  }

  if (input.snapshot.remainingObligationKobo > 0) {
    const shiftedDue = addUtcDays(
      input.snapshot.goalDueOn < input.today
        ? input.today
        : input.snapshot.goalDueOn,
      14,
    );
    const shiftedSnapshot = {
      ...input.snapshot,
      goalDueOn: shiftedDue,
    };
    const shifted = optionForecast(
      { ...base, snapshot: shiftedSnapshot },
      modeled,
      shiftedSnapshot,
    );
    if (!('error' in shifted)) {
      options.push({
        id: 'shift_target',
        kind: 'shift_target',
        title: 'Shift the goal date',
        detail: `Move the active goal due date to ${shiftedDue}.`,
        planEntryId: null,
        amountKobo: null,
        dueOn: null,
        goalDueOn: shiftedDue,
        purchaseLimitKobo: null,
        projectedGap: shifted.firstGap ?? null,
      });
    }
  }

  return { baseline, projected, gap, options };
}
