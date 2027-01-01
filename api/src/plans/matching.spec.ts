import {
  datesAlign,
  directionForKind,
  keepStoredMatch,
  proposeMatches,
  reservedCommitmentKobo,
  skipKey,
  transactionMatchesOccurrence,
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

  it('does not auto-match a payment dated after today even inside the due-date window', () => {
    expect(
      proposeMatches({
        occurrences: [loan],
        transactions: [
          {
            id: 'txn_future',
            amountKobo: 5_000_000,
            direction: 'out',
            occurredAt: new Date('2027-02-20T12:00:00.000Z'),
            transferRef: null,
          },
        ],
        matchedTransactionIds: new Set(),
        matchedOccurrenceKeys: new Set(),
        skipped: new Set(),
        today: '2027-02-16',
      }),
    ).toEqual({ auto: [], suggestions: [] });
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
    expect(unmatchedOccurrences([loan], new Set())).toEqual([loan]);
  });

  it('does not reserve income and ignores already matched or skipped payments', () => {
    const salary: PlanOccurrence = {
      ...loan,
      entryId: 'salary',
      kind: 'income',
      name: 'Salary',
      amountKobo: 10_000_000,
    };
    expect(directionForKind('income')).toBe('in');
    expect(directionForKind('essential')).toBe('out');
    expect(reservedCommitmentKobo([salary, loan], new Set())).toBe(5_000_000);

    const payment = {
      id: 'txn_1',
      amountKobo: 5_000_000,
      direction: 'out' as const,
      occurredAt: new Date('2027-02-16T12:00:00.000Z'),
      transferRef: null,
    };
    expect(
      proposeMatches({
        occurrences: [loan],
        transactions: [payment],
        matchedTransactionIds: new Set(['txn_1']),
        matchedOccurrenceKeys: new Set(),
        skipped: new Set(),
        today: '2027-02-16',
      }).auto,
    ).toEqual([]);
    expect(
      proposeMatches({
        occurrences: [loan],
        transactions: [payment],
        matchedTransactionIds: new Set(),
        matchedOccurrenceKeys: new Set(['loan:2027-02-16']),
        skipped: new Set(),
        today: '2027-02-16',
      }).auto,
    ).toEqual([]);
    expect(
      proposeMatches({
        occurrences: [loan],
        transactions: [payment],
        matchedTransactionIds: new Set(),
        matchedOccurrenceKeys: new Set(),
        skipped: new Set([skipKey('txn_1', 'loan', '2027-02-16')]),
        today: '2027-02-16',
      }).auto,
    ).toEqual([]);
  });

  it('rejects transfers, direction or amount mismatches, and dates outside the window', () => {
    const payment = {
      id: 'txn_1',
      amountKobo: 5_000_000,
      direction: 'out',
      occurredAt: new Date('2027-02-16T12:00:00.000Z'),
      transferRef: null,
    };
    expect(
      transactionMatchesOccurrence(
        { ...payment, transferRef: 'xfer' },
        loan,
        '2027-02-16',
      ),
    ).toBe(false);
    expect(
      transactionMatchesOccurrence(
        { ...payment, direction: 'in' },
        loan,
        '2027-02-16',
      ),
    ).toBe(false);
    expect(
      transactionMatchesOccurrence(
        { ...payment, amountKobo: 4_000_000 },
        loan,
        '2027-02-16',
      ),
    ).toBe(false);
    expect(
      transactionMatchesOccurrence(
        {
          ...payment,
          occurredAt: new Date('2027-02-20T12:00:00.000Z'),
        },
        loan,
        '2027-02-16',
      ),
    ).toBe(false);
    expect(keepStoredMatch(loan, payment, '2027-02-16')).toBe(true);
    expect(
      keepStoredMatch(
        loan,
        { ...payment, amountKobo: 6_000_000 },
        '2027-02-16',
      ),
    ).toBe(true);
    expect(keepStoredMatch(undefined, payment, '2027-02-16')).toBe(true);
    expect(
      keepStoredMatch(
        undefined,
        {
          ...payment,
          occurredAt: new Date('2027-02-20T12:00:00.000Z'),
        },
        '2027-02-16',
      ),
    ).toBe(false);
    expect(keepStoredMatch(loan, undefined, '2027-02-16')).toBe(false);
    expect(
      keepStoredMatch(
        loan,
        { ...payment, amountKobo: 4_000_000 },
        '2027-02-16',
      ),
    ).toBe(false);
    expect(datesAlign(loan, '2027-02-08', '2027-02-16')).toBe(false);
    expect(datesAlign(loan, '2027-03-10', '2027-02-16')).toBe(false);
    expect(
      datesAlign({ ...loan, overdue: true }, '2027-02-20', '2027-02-20'),
    ).toBe(true);
    expect(
      datesAlign({ ...loan, overdue: true }, '2027-02-21', '2027-02-20'),
    ).toBe(false);

    const salary: PlanOccurrence = {
      ...loan,
      entryId: 'salary',
      kind: 'income',
      name: 'Salary',
      amountKobo: 10_000_000,
    };
    expect(
      transactionMatchesOccurrence(
        {
          id: 'txn_in',
          amountKobo: 10_000_000,
          direction: 'in',
          occurredAt: new Date('2027-02-16T12:00:00.000Z'),
          transferRef: null,
        },
        salary,
        '2027-02-16',
      ),
    ).toBe(true);
  });

  it('does not auto-match a late payment to the next cycle when the prior match still occupies it', () => {
    const nextLoan: PlanOccurrence = {
      ...loan,
      date: '2027-03-02',
      occurrenceOn: '2027-03-02',
    };
    const latePayment = {
      id: 'txn_late',
      amountKobo: 5_000_000,
      direction: 'out' as const,
      occurredAt: new Date('2027-02-23T12:00:00.000Z'),
      transferRef: null,
    };
    expect(
      proposeMatches({
        occurrences: [nextLoan],
        transactions: [latePayment],
        matchedTransactionIds: new Set(),
        matchedOccurrenceKeys: new Set(),
        skipped: new Set(),
        today: '2027-03-02',
      }).auto,
    ).toEqual([
      {
        transactionId: 'txn_late',
        planEntryId: 'loan',
        occurrenceOn: '2027-03-02',
      },
    ]);
    expect(
      proposeMatches({
        occurrences: [nextLoan],
        transactions: [latePayment],
        matchedTransactionIds: new Set(['txn_late']),
        matchedOccurrenceKeys: new Set(['loan:2027-02-16']),
        skipped: new Set(),
        today: '2027-03-02',
      }).auto,
    ).toEqual([]);
  });

  it('auto-matches unique pairs then skips leftover candidates that share those ids', () => {
    const second: PlanOccurrence = {
      ...loan,
      entryId: 'fees',
      name: 'Fees',
      amountKobo: 2_000_000,
    };
    const result = proposeMatches({
      occurrences: [loan, second],
      transactions: [
        {
          id: 'txn_loan',
          amountKobo: 5_000_000,
          direction: 'out',
          occurredAt: new Date('2027-02-16T12:00:00.000Z'),
          transferRef: null,
        },
        {
          id: 'txn_fees',
          amountKobo: 2_000_000,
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
    expect(result.auto).toEqual([
      {
        transactionId: 'txn_loan',
        planEntryId: 'loan',
        occurrenceOn: '2027-02-16',
      },
      {
        transactionId: 'txn_fees',
        planEntryId: 'fees',
        occurrenceOn: '2027-02-16',
      },
    ]);
    expect(result.suggestions).toEqual([]);
  });

  it('does not auto-match a skipped payment onto a later cycle of the same entry', () => {
    const nextLoan: PlanOccurrence = {
      ...loan,
      date: '2027-03-02',
      occurrenceOn: '2027-03-02',
    };
    const latePayment = {
      id: 'txn_late',
      amountKobo: 5_000_000,
      direction: 'out' as const,
      occurredAt: new Date('2027-02-23T12:00:00.000Z'),
      transferRef: null,
    };
    const skipped = proposeMatches({
      occurrences: [loan, nextLoan],
      transactions: [latePayment],
      matchedTransactionIds: new Set(),
      matchedOccurrenceKeys: new Set(),
      skipped: new Set([skipKey('txn_late', 'loan', '2027-02-16')]),
      today: '2027-03-02',
    });
    expect(skipped.auto).toEqual([]);
    expect(skipped.suggestions).toEqual([
      expect.objectContaining({
        transactionId: 'txn_late',
        planEntryId: 'loan',
        occurrenceOn: '2027-03-02',
      }),
    ]);
  });
});
