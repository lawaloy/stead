import {
  proposeMatches,
  reservedCommitmentKobo,
  unmatchedOccurrences,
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
const rent: PlanOccurrence = {
  ...loan,
  entryId: 'rent',
  name: 'Rent',
};

describe('plan payment matching', () => {
  it('auto-matches a unique payment and leaves ambiguous pairs as suggestions', () => {
    const unique = proposeMatches({
      occurrences: [loan],
      transactions: [
        {
          id: 'txn_1',
          amountKobo: 5_000_000,
          direction: 'out',
          occurredAt: new Date('2027-02-16T12:00:00.000Z'),
          transferRef: null,
        },
      ],
      matchedTransactionIds: new Set(),
      matchedOccurrenceKeys: new Set(),
      skipped: new Set(),
      today: '2027-02-16',
    });
    expect(unique.auto).toEqual([
      {
        transactionId: 'txn_1',
        planEntryId: 'loan',
        occurrenceOn: '2027-02-16',
      },
    ]);

    const ambiguous = proposeMatches({
      occurrences: [loan, rent],
      transactions: [
        {
          id: 'txn_1',
          amountKobo: 5_000_000,
          direction: 'out',
          occurredAt: new Date('2027-02-16T12:00:00.000Z'),
          transferRef: null,
        },
      ],
      matchedTransactionIds: new Set(),
      matchedOccurrenceKeys: new Set(),
      skipped: new Set(),
      today: '2027-02-16',
    });
    expect(ambiguous.auto).toEqual([]);
    expect(ambiguous.suggestions).toHaveLength(2);
  });

  it('ignores transfers, skipped pairs, and payments outside the date window', () => {
    expect(
      proposeMatches({
        occurrences: [loan],
        transactions: [
          {
            id: 'txn_transfer',
            amountKobo: 5_000_000,
            direction: 'out',
            occurredAt: new Date('2027-02-16T12:00:00.000Z'),
            transferRef: 'xfer',
          },
          {
            id: 'txn_late',
            amountKobo: 5_000_000,
            direction: 'out',
            occurredAt: new Date('2027-03-20T12:00:00.000Z'),
            transferRef: null,
          },
        ],
        matchedTransactionIds: new Set(),
        matchedOccurrenceKeys: new Set(),
        skipped: new Set(['txn_late:loan:2027-02-16']),
        today: '2027-02-16',
      }),
    ).toEqual({ auto: [], suggestions: [] });
  });

  it('excludes matched cost occurrences from the spending reserve', () => {
    expect(reservedCommitmentKobo([loan], new Set())).toBe(5_000_000);
    expect(reservedCommitmentKobo([loan], new Set(['loan:2027-02-16']))).toBe(
      0,
    );
    expect(unmatchedOccurrences([loan], new Set(['loan:2027-02-16']))).toEqual(
      [],
    );
  });
});
