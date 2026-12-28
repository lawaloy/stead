import { addUtcDays } from './dates';
import {
  MATCH_WINDOW_AFTER_DAYS,
  MATCH_WINDOW_BEFORE_DAYS,
  datesAlign,
  proposeMatches,
} from './matching';
import type { PlanOccurrence } from './recurrence';

const loan: PlanOccurrence = {
  entryId: 'loan',
  kind: 'repayment',
  name: 'Loan',
  amountKobo: 5_000_000,
  date: '2027-02-16',
  occurrenceOn: '2027-02-16',
  overdue: false,
};

const paymentOn = (occurredOn: string) => ({
  id: 'txn_1',
  amountKobo: 5_000_000,
  direction: 'out' as const,
  occurredAt: new Date(`${occurredOn}T12:00:00.000Z`),
  transferRef: null,
});

describe('plan payment match window inclusive bounds', () => {
  it('includes the 7-day-early and 14-day-late edges and rejects the next day', () => {
    const earliest = addUtcDays(loan.occurrenceOn, -MATCH_WINDOW_BEFORE_DAYS);
    const latest = addUtcDays(loan.occurrenceOn, MATCH_WINDOW_AFTER_DAYS);
    const beforeWindow = addUtcDays(
      loan.occurrenceOn,
      -MATCH_WINDOW_BEFORE_DAYS - 1,
    );
    const afterWindow = addUtcDays(
      loan.occurrenceOn,
      MATCH_WINDOW_AFTER_DAYS + 1,
    );

    expect(earliest).toBe('2027-02-09');
    expect(latest).toBe('2027-03-02');
    expect(datesAlign(loan, earliest, '2027-02-16')).toBe(true);
    expect(datesAlign(loan, latest, '2027-02-16')).toBe(true);
    expect(datesAlign(loan, beforeWindow, '2027-02-16')).toBe(false);
    expect(datesAlign(loan, afterWindow, '2027-02-16')).toBe(false);

    const early = proposeMatches({
      occurrences: [loan],
      transactions: [paymentOn(earliest)],
      matchedTransactionIds: new Set(),
      matchedOccurrenceKeys: new Set(),
      skipped: new Set(),
      today: '2027-02-16',
    });
    expect(early.auto).toEqual([
      {
        transactionId: 'txn_1',
        planEntryId: 'loan',
        occurrenceOn: '2027-02-16',
      },
    ]);

    expect(
      proposeMatches({
        occurrences: [loan],
        transactions: [paymentOn(latest)],
        matchedTransactionIds: new Set(),
        matchedOccurrenceKeys: new Set(),
        skipped: new Set(),
        today: '2027-02-16',
      }).auto,
    ).toEqual([]);

    const late = proposeMatches({
      occurrences: [loan],
      transactions: [paymentOn(latest)],
      matchedTransactionIds: new Set(),
      matchedOccurrenceKeys: new Set(),
      skipped: new Set(),
      today: latest,
    });
    expect(late.auto).toEqual([
      {
        transactionId: 'txn_1',
        planEntryId: 'loan',
        occurrenceOn: '2027-02-16',
      },
    ]);

    const tooLate = proposeMatches({
      occurrences: [loan],
      transactions: [paymentOn(afterWindow)],
      matchedTransactionIds: new Set(),
      matchedOccurrenceKeys: new Set(),
      skipped: new Set(),
      today: afterWindow,
    });
    expect(tooLate).toEqual({ auto: [], suggestions: [] });
  });
});
