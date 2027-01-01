import type { PlanEntryKind } from '@prisma/client';
import { addUtcDays } from './dates';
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

const utcDay = (value: Date) => value.toISOString().slice(0, 10);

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
  return utcDay(transaction.occurredAt) <= today;
}

export function transactionMatchesOccurrence(
  transaction: MatchableTransaction,
  occurrence: PlanOccurrence,
  today: string,
) {
  if (!inTrackedBalance(transaction, today)) return false;
  if (transaction.direction !== directionForKind(occurrence.kind)) return false;
  if (transaction.amountKobo !== occurrence.amountKobo) return false;
  return datesAlign(occurrence, utcDay(transaction.occurredAt), today);
}

export function keepStoredMatch(
  occurrence: PlanOccurrence | undefined,
  transaction: MatchableTransaction | undefined,
  today: string,
) {
  if (!transaction || !inTrackedBalance(transaction, today)) return false;
  if (!occurrence) return true;
  if (transaction.direction !== directionForKind(occurrence.kind)) return false;
  if (transaction.amountKobo < occurrence.amountKobo) return false;
  return datesAlign(occurrence, utcDay(transaction.occurredAt), today);
}

const skipPairKey = (transactionId: string, planEntryId: string) =>
  `${transactionId}:${planEntryId}`;

const skipPairFromKey = (key: string) => {
  const occurrenceSep = key.lastIndexOf(':');
  return occurrenceSep === -1 ? key : key.slice(0, occurrenceSep);
};

export function skipKey(
  transactionId: string,
  planEntryId: string,
  occurrenceOn: string,
) {
  return `${transactionId}:${planEntryId}:${occurrenceOn}`;
}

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
  skipped: Set<string>;
  today: string;
}) {
  const openOccurrences = occurrences.filter(
    (occurrence) =>
      !matchedOccurrenceKeys.has(
        occurrenceKey(occurrence.entryId, occurrence.occurrenceOn),
      ),
  );
  const openTransactions = transactions.filter(
    (transaction) => !matchedTransactionIds.has(transaction.id),
  );

  const skippedPairs = new Set([...skipped].map((key) => skipPairFromKey(key)));
  const candidates = openOccurrences.flatMap((occurrence) =>
    openTransactions
      .filter(
        (transaction) =>
          !skipped.has(
            skipKey(
              transaction.id,
              occurrence.entryId,
              occurrence.occurrenceOn,
            ),
          ) && transactionMatchesOccurrence(transaction, occurrence, today),
      )
      .map((transaction) => ({ occurrence, transaction })),
  );
  const autoCandidates = candidates.filter(
    (candidate) =>
      !skippedPairs.has(
        skipPairKey(candidate.transaction.id, candidate.occurrence.entryId),
      ),
  );

  const byOccurrence = new Map<string, typeof autoCandidates>();
  const byTransaction = new Map<string, typeof autoCandidates>();
  for (const candidate of autoCandidates) {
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

  const auto: Array<{
    transactionId: string;
    planEntryId: string;
    occurrenceOn: string;
  }> = [];
  const usedTransactions = new Set<string>();
  const usedOccurrences = new Set<string>();
  for (const candidate of autoCandidates) {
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
      date: utcDay(candidate.transaction.occurredAt),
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
