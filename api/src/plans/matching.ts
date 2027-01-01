import type { PlanEntryKind } from '@prisma/client';
import { addUtcDays, utcDate } from './dates';
import type { PlanOccurrence } from './recurrence';

export const MATCH_WINDOW_BEFORE_DAYS = 7;
export const MATCH_WINDOW_AFTER_DAYS = 14;

export type MatchableTransaction = {
  id: string;
  amountKobo: number;
  direction: string;
  occurredAt: Date;
  transferRef: string | null;
};

export type PlanPaymentMatchView = {
  id: string;
  transactionId: string;
  planEntryId: string;
  occurrenceOn: string;
  source: 'auto' | 'manual';
};

export type PlanMatchSuggestion = {
  transactionId: string;
  planEntryId: string;
  occurrenceOn: string;
  name: string;
  amountKobo: number;
  date: string;
};

export type MatchInput = Pick<
  PlanMatchSuggestion,
  'transactionId' | 'planEntryId' | 'occurrenceOn'
>;

export const occurrenceKey = (entryId: string, occurrenceOn: string) =>
  `${entryId}:${occurrenceOn}`;

export function directionForKind(kind: PlanEntryKind) {
  return kind === 'income' ? 'in' : 'out';
}

export function datesAlign(
  occurrence: Pick<PlanOccurrence, 'occurrenceOn' | 'overdue'>,
  occurredOn: string,
  today: string,
) {
  const earliest = addUtcDays(
    occurrence.occurrenceOn,
    -MATCH_WINDOW_BEFORE_DAYS,
  );
  const latest = occurrence.overdue
    ? today
    : addUtcDays(occurrence.occurrenceOn, MATCH_WINDOW_AFTER_DAYS);
  return occurredOn >= earliest && occurredOn <= latest;
}

export function inTrackedBalance(
  transaction: Pick<MatchableTransaction, 'occurredAt' | 'transferRef'>,
  today: string,
) {
  if (transaction.transferRef) return false;
  return utcDate(transaction.occurredAt) <= today;
}

function paymentFits(
  transaction: MatchableTransaction,
  occurrence: PlanOccurrence,
  today: string,
  mode: 'new' | 'stored',
) {
  if (!inTrackedBalance(transaction, today)) return false;
  if (transaction.direction !== directionForKind(occurrence.kind)) return false;
  const coversCost =
    mode === 'stored' &&
    occurrence.kind !== 'income' &&
    transaction.amountKobo >= occurrence.amountKobo;
  if (!coversCost && transaction.amountKobo !== occurrence.amountKobo)
    return false;
  return datesAlign(occurrence, utcDate(transaction.occurredAt), today);
}

export function transactionMatchesOccurrence(
  transaction: MatchableTransaction,
  occurrence: PlanOccurrence,
  today: string,
) {
  return paymentFits(transaction, occurrence, today, 'new');
}

export function keepStoredMatch(
  occurrence: PlanOccurrence | undefined,
  transaction: MatchableTransaction | undefined,
  today: string,
) {
  if (!transaction) return false;
  if (!occurrence) return inTrackedBalance(transaction, today);
  return paymentFits(transaction, occurrence, today, 'stored');
}

const paymentKey = (transactionId: string, planEntryId: string) =>
  `${transactionId}:${planEntryId}`;

export function proposeMatches({
  occurrences,
  transactions,
  matchedTransactionIds,
  matchedOccurrenceKeys,
  skipped,
  today,
}: {
  occurrences: PlanOccurrence[];
  transactions: MatchableTransaction[];
  matchedTransactionIds: Set<string>;
  matchedOccurrenceKeys: Set<string>;
  skipped: MatchInput[];
  today: string;
}) {
  // A declined date stays hidden. Other dates for that payment and entry
  // require confirmation even when only one instalment is left.
  const skippedDates = new Map<string, Set<string>>();
  for (const { transactionId, planEntryId, occurrenceOn } of skipped) {
    const key = paymentKey(transactionId, planEntryId);
    const dates = skippedDates.get(key) ?? new Set<string>();
    dates.add(occurrenceOn);
    skippedDates.set(key, dates);
  }
  const openOccurrences = occurrences.filter(
    (occurrence) =>
      !matchedOccurrenceKeys.has(
        occurrenceKey(occurrence.entryId, occurrence.occurrenceOn),
      ),
  );
  const openTransactions = transactions.filter(
    (transaction) => !matchedTransactionIds.has(transaction.id),
  );

  const candidates = openOccurrences.flatMap((occurrence) =>
    openTransactions
      .filter(
        (transaction) =>
          !skippedDates
            .get(paymentKey(transaction.id, occurrence.entryId))
            ?.has(occurrence.occurrenceOn) &&
          transactionMatchesOccurrence(transaction, occurrence, today),
      )
      .map((transaction) => ({ occurrence, transaction })),
  );

  const byOccurrence = new Map<string, typeof candidates>();
  const byTransaction = new Map<string, typeof candidates>();
  for (const candidate of candidates) {
    const occurrenceId = occurrenceKey(
      candidate.occurrence.entryId,
      candidate.occurrence.occurrenceOn,
    );
    byOccurrence.set(occurrenceId, [
      ...(byOccurrence.get(occurrenceId) ?? []),
      candidate,
    ]);
    byTransaction.set(candidate.transaction.id, [
      ...(byTransaction.get(candidate.transaction.id) ?? []),
      candidate,
    ]);
  }

  const auto: MatchInput[] = [];
  const usedTransactions = new Set<string>();
  const usedOccurrences = new Set<string>();
  for (const candidate of candidates) {
    const occurrenceId = occurrenceKey(
      candidate.occurrence.entryId,
      candidate.occurrence.occurrenceOn,
    );
    if (
      usedTransactions.has(candidate.transaction.id) ||
      usedOccurrences.has(occurrenceId)
    ) {
      continue;
    }
    if (
      !skippedDates.has(
        paymentKey(candidate.transaction.id, candidate.occurrence.entryId),
      ) &&
      (byOccurrence.get(occurrenceId) ?? []).length === 1 &&
      (byTransaction.get(candidate.transaction.id) ?? []).length === 1
    ) {
      auto.push({
        transactionId: candidate.transaction.id,
        planEntryId: candidate.occurrence.entryId,
        occurrenceOn: candidate.occurrence.occurrenceOn,
      });
      usedTransactions.add(candidate.transaction.id);
      usedOccurrences.add(occurrenceId);
    }
  }

  const suggestions: PlanMatchSuggestion[] = candidates
    .filter((candidate) => {
      const occurrenceId = occurrenceKey(
        candidate.occurrence.entryId,
        candidate.occurrence.occurrenceOn,
      );
      return (
        !usedTransactions.has(candidate.transaction.id) &&
        !usedOccurrences.has(occurrenceId)
      );
    })
    .map((candidate) => ({
      transactionId: candidate.transaction.id,
      planEntryId: candidate.occurrence.entryId,
      occurrenceOn: candidate.occurrence.occurrenceOn,
      name: candidate.occurrence.name,
      amountKobo: candidate.occurrence.amountKobo,
      date: utcDate(candidate.transaction.occurredAt),
    }));

  return { auto, suggestions };
}

export function reservedCommitmentKobo(
  occurrences: PlanOccurrence[],
  matchedOccurrenceKeys: Set<string>,
) {
  return occurrences
    .filter(
      (occurrence) =>
        occurrence.kind !== 'income' &&
        !matchedOccurrenceKeys.has(
          occurrenceKey(occurrence.entryId, occurrence.occurrenceOn),
        ),
    )
    .reduce((sum, occurrence) => sum + occurrence.amountKobo, 0);
}

export function unmatchedOccurrences(
  occurrences: PlanOccurrence[],
  matchedOccurrenceKeys: Set<string>,
) {
  return occurrences.filter(
    (occurrence) =>
      !matchedOccurrenceKeys.has(
        occurrenceKey(occurrence.entryId, occurrence.occurrenceOn),
      ),
  );
}
