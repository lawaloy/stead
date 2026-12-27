import { buildRecoveryPreview } from './recovery';

const snapshot = {
  goalName: 'School fees',
  goalDueOn: '2027-02-08',
  remainingObligationKobo: 9_000_000,
  estimatedBalanceKobo: 12_000_000,
  goalSavedKobo: 0,
  goalTotalKobo: 9_000_000,
};

const occurrences = [
  {
    entryId: 'pay',
    kind: 'income' as const,
    name: 'Salary',
    amountKobo: 10_000_000,
    date: '2027-02-15',
    occurrenceOn: '2027-02-15',
    overdue: false,
  },
  {
    entryId: 'food',
    kind: 'essential' as const,
    name: 'Essentials',
    amountKobo: 7_000_000,
    date: '2027-02-04',
    occurrenceOn: '2027-02-04',
    overdue: false,
  },
];

describe('buildRecoveryPreview', () => {
  it('shows the gap after a missed paycheck and offers trim, pause, and reschedule options', () => {
    const preview = buildRecoveryPreview({
      snapshot,
      today: '2027-02-01',
      horizonEnd: '2027-05-02',
      occurrences,
      scenario: { kind: 'missed_income', planEntryId: 'pay' },
    });
    expect('error' in preview).toBe(false);
    if ('error' in preview) return;
    expect(preview.projected.firstGap).toBeDefined();
    expect(preview.options.map((option) => option.kind)).toEqual(
      expect.arrayContaining(['trim', 'pause', 'reschedule', 'shift_target']),
    );
  });

  it('models an existing shortfall and a reduced paycheck', () => {
    const existing = buildRecoveryPreview({
      snapshot,
      today: '2027-02-01',
      horizonEnd: '2027-05-02',
      occurrences,
      scenario: { kind: 'existing_shortfall', purchaseKobo: 1_000_000 },
    });
    expect('error' in existing).toBe(false);

    const reduced = buildRecoveryPreview({
      snapshot,
      today: '2027-02-01',
      horizonEnd: '2027-05-02',
      occurrences,
      scenario: {
        kind: 'reduced_income',
        planEntryId: 'pay',
        amountKobo: 4_000_000,
      },
    });
    expect('error' in reduced).toBe(false);
  });

  it('rejects incomplete or unknown income scenarios', () => {
    expect(
      buildRecoveryPreview({
        snapshot,
        today: '2027-02-01',
        horizonEnd: '2027-05-02',
        occurrences,
        scenario: { kind: 'missed_income' },
      }),
    ).toEqual({ error: 'Choose the income entry that changed.' });
    expect(
      buildRecoveryPreview({
        snapshot,
        today: '2027-02-01',
        horizonEnd: '2027-05-02',
        occurrences,
        scenario: { kind: 'missed_income', planEntryId: 'missing' },
      }),
    ).toEqual({ error: 'That income entry is not in the saved plan.' });
    expect(
      buildRecoveryPreview({
        snapshot,
        today: '2027-02-01',
        horizonEnd: '2027-05-02',
        occurrences,
        scenario: { kind: 'existing_shortfall', purchaseKobo: -1 },
      }),
    ).toEqual({ error: 'Enter a valid purchase amount or leave it blank.' });
    expect(
      buildRecoveryPreview({
        snapshot,
        today: '2027-02-01',
        horizonEnd: '2027-05-02',
        occurrences,
        scenario: {
          kind: 'reduced_income',
          planEntryId: 'pay',
          amountKobo: 1.5,
        },
      }),
    ).toEqual({ error: 'Enter the reduced paycheck as a positive amount.' });
  });

  it('rejects a reduced paycheck without a positive amount', () => {
    expect(
      buildRecoveryPreview({
        snapshot,
        today: '2027-02-01',
        horizonEnd: '2027-05-02',
        occurrences,
        scenario: { kind: 'reduced_income', planEntryId: 'pay' },
      }),
    ).toEqual({ error: 'Enter the reduced paycheck as a positive amount.' });
  });

  it('models pause and trim against the whole remaining saved series', () => {
    const rent = (occurrenceOn: string) => ({
      entryId: 'rent',
      kind: 'essential' as const,
      name: 'Rent',
      amountKobo: 2_000_000,
      date: occurrenceOn,
      occurrenceOn,
      overdue: false,
    });
    const preview = buildRecoveryPreview({
      snapshot: {
        ...snapshot,
        estimatedBalanceKobo: 1_500_000,
        remainingObligationKobo: 0,
        goalTotalKobo: 0,
      },
      today: '2027-02-01',
      horizonEnd: '2027-05-02',
      occurrences: [rent('2027-02-01'), rent('2027-03-01'), rent('2027-04-01')],
      cadences: [{ id: 'rent', cadence: 'monthly' }],
      scenario: { kind: 'existing_shortfall' },
    });
    expect('error' in preview).toBe(false);
    if ('error' in preview) return;

    const pauseFirst = preview.options.find(
      (option) => option.id === 'pause:rent:2027-02-01',
    );
    expect(pauseFirst?.detail).toMatch(/from this date onward/);
    expect(pauseFirst?.projectedGap).toBeNull();

    const pauseMarch = preview.options.find(
      (option) => option.id === 'pause:rent:2027-03-01',
    );
    expect(pauseMarch?.projectedGap).toEqual(
      expect.objectContaining({ date: '2027-02-01' }),
    );

    expect(
      preview.options.filter((option) => option.kind === 'trim'),
    ).toHaveLength(1);
    expect(preview.options.some((option) => option.kind === 'reschedule')).toBe(
      false,
    );
  });
});
