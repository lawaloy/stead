import type { CashAccount, Transaction } from '@prisma/client';
import { reconcile, exactKobo } from './ledger';

const today = new Date('2027-01-10T12:00:00Z');
const day = new Date('2027-01-10T00:00:00Z');
const a: CashAccount = {
  id: 'a',
  name: 'Current',
  userId: 'owner',
  currency: 'NGN',
  openingKobo: 4_000_000n,
  openingOn: day,
  checkedOn: day,
  closingKobo: 6_000_000n,
  coverage: 'complete',
  updatedAt: today,
};
const b = {
  ...a,
  id: 'b',
  name: 'Savings',
  openingKobo: 0n,
  closingKobo: 1_000_000n,
};
const credit: Transaction = {
  id: 'credit',
  cashAccountId: 'a',
  amountKobo: 3_000_000n,
  occurredAt: today,
  goalId: 'goal',
  createdAt: today,
  direction: 'in',
  transferRef: null,
  importFingerprint: null,
  distinctPayment: false,
  userId: 'owner',
  note: null,
};
const debit = {
  ...credit,
  id: 'debit',
  goalId: null,
  amountKobo: 1_000_000n,
  direction: 'out',
};

describe('trusted starting balance', () => {
  it('uses activity from the inclusive opening day, protects the tagged amount once and ignores future entries', () => {
    const { sheet, goalSavedKobo } = reconcile(
      [a],
      [
        credit,
        debit,
        { ...debit, occurredAt: new Date('2027-01-09T23:59:59Z') },
        { ...credit, occurredAt: new Date('2027-01-11T00:00:00Z') },
      ],
      today,
      'goal',
    );
    expect(sheet).toMatchObject({
      issues: [],
      totalKobo: 6_000_000,
      externalIncomeKobo: 3_000_000,
      accounts: [
        {
          name: 'Current',
          openingKobo: 4_000_000,
          differenceKobo: 0,
          calculatedKobo: 6_000_000,
        },
      ],
    });
    expect(goalSavedKobo).toBe(3_000_000);
  });
  it('checks historical closing on its own day, even when there is newer activity', () => {
    const earlier = new Date('2027-01-09');
    const { sheet } = reconcile(
      [
        {
          ...a,
          openingOn: earlier,
          checkedOn: earlier,
          coverage: 'incomplete',
        },
      ],
      [credit],
      today,
    );
    expect(sheet.accounts[0]).toMatchObject({
      differenceKobo: -2_000_000,
      calculatedKobo: 7_000_000,
    });
    expect(sheet.issues).toEqual([
      expect.stringContaining('missing'),
      expect.stringContaining('update'),
      expect.stringContaining('opening'),
    ]);
  });
  it('requires both equal and opposite entries on distinct accounts and excludes transfers from income', () => {
    const out = { ...debit, transferRef: 'pair' };
    const incoming = { ...out, id: 'leg', cashAccountId: 'b', direction: 'in' };
    const accounts = [{ ...a, closingKobo: 3_000_000n }, b];
    expect(reconcile(accounts, [out, incoming], today).sheet).toMatchObject({
      issues: [],
      externalIncomeKobo: 0,
      totalKobo: 4_000_000,
    });
    for (const legs of [
      [out],
      [out, { ...incoming, amountKobo: 1n }],
      [out, { ...incoming, direction: 'out' }],
      [out, { ...incoming, cashAccountId: 'a' }],
      [out, incoming, incoming],
      [out, { ...incoming, cashAccountId: null }],
    ]) {
      expect(reconcile(accounts, legs, today).sheet.issues).toContainEqual(
        expect.stringContaining('pair'),
      );
    }
  });
  it('keeps unassigned activity out of configured balances and flags same-day matches until reviewed', () => {
    const manual = { ...debit, id: 'manual', note: 'Lunch' };
    const imported = { ...debit, id: 'imported', importFingerprint: 'opaque' };
    const { sheet } = reconcile(
      [a],
      [manual, imported, { ...credit, cashAccountId: null }],
      today,
    );
    expect(sheet.totalKobo).toBe(2_000_000);
    expect(sheet.possibleDuplicates[0].map((row) => row.id)).toEqual([
      'manual',
      'imported',
    ]);
    expect(sheet.possibleDuplicates[0][0]).not.toHaveProperty(
      'importFingerprint',
    );
    expect(sheet.issues).toContainEqual(expect.stringContaining('unassigned'));
    const reviewed = [manual, imported].map((row) => ({
      ...row,
      distinctPayment: true,
    }));
    expect(reconcile([a], reviewed, today).sheet.possibleDuplicates).toEqual(
      [],
    );
    expect(
      reconcile([a], [...reviewed, debit], today).sheet.possibleDuplicates,
    ).toHaveLength(1);
  });
  it('rejects unsupported currencies, invalid coverage and unsafe totals', () => {
    expect(() => reconcile([{ ...a, currency: 'USD' }], [], today)).toThrow(
      'Unsupported',
    );
    expect(() => reconcile([{ ...a, coverage: 'unknown' }], [], today)).toThrow(
      'Unsupported',
    );
    expect(() => exactKobo(9_007_199_254_740_992n)).toThrow('range');
  });
});
