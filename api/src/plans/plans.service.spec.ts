import { BadRequestException, NotFoundException } from '@nestjs/common';
import { DashboardService } from '../dashboard/dashboard.service';
import { PrismaService } from '../prisma/prisma.service';
import { PlanCashService } from './plan-cash.service';
import { PlansService } from './plans.service';

const today = new Date('2027-02-01T12:00:00.000Z');
const stored = {
  id: 'entry_1',
  userId: 'user_1',
  planId: 'plan_1',
  kind: 'repayment' as const,
  name: 'Loan',
  amountKobo: 5_000_000n,
  startsOn: new Date('2027-02-16T00:00:00.000Z'),
  dueOn: new Date('2027-02-16T00:00:00.000Z'),
  cadence: 'one_off' as const,
  endsOn: null,
  goalId: null,
  createdAt: today,
  updatedAt: today,
};

describe('PlansService', () => {
  const prisma = {
    plan: {
      findUnique: jest.fn(),
      upsert: jest.fn(),
      update: jest.fn(),
    },
    planEntry: {
      create: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    goal: { findFirst: jest.fn() },
    $transaction: jest.fn(),
  };
  const dashboard = { getStability: jest.fn() };
  const planCash = {
    snapshot: jest.fn(),
    confirmMatch: jest.fn(),
    skipMatch: jest.fn(),
    unmatch: jest.fn(),
  };
  let service: PlansService;

  const cashSnapshot = {
    unmatchedOccurrences: [
      {
        entryId: 'entry_1',
        kind: 'repayment',
        name: 'Loan',
        amountKobo: 5_000_000,
        date: '2027-02-16',
        occurrenceOn: '2027-02-16',
        overdue: false,
      },
    ],
    occurrences: [
      {
        entryId: 'entry_1',
        kind: 'repayment',
        name: 'Loan',
        amountKobo: 5_000_000,
        date: '2027-02-16',
        occurrenceOn: '2027-02-16',
        overdue: false,
      },
    ],
    matches: [],
    matchSuggestions: [],
    horizonEnd: '2027-05-02',
  };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new PlansService(
      prisma as unknown as PrismaService,
      dashboard as unknown as DashboardService,
      planCash as unknown as PlanCashService,
    );
    planCash.snapshot.mockResolvedValue(cashSnapshot);
    prisma.$transaction.mockImplementation(
      (callback: (tx: typeof prisma) => Promise<unknown>) => callback(prisma),
    );
  });

  it('returns saved entries and pauses the forecast when balances need attention', async () => {
    prisma.plan.findUnique.mockResolvedValue({
      updatedAt: today,
      entries: [stored],
    });
    dashboard.getStability.mockResolvedValue({
      ok: true,
      balanceIssues: ['Check the closing balance'],
      goal: { dueDate: '2027-02-08T12:00:00.000Z', name: 'School fees' },
      metrics: {},
    });

    await expect(service.getPlan('user_1', today)).resolves.toMatchObject({
      entries: [{ id: 'entry_1', name: 'Loan' }],
      forecastPaused: true,
      forecast: null,
      balanceIssues: ['Check the closing balance'],
    });
  });

  it('pauses the forecast when there is no active goal', async () => {
    prisma.plan.findUnique.mockResolvedValue(null);
    dashboard.getStability.mockResolvedValue({
      ok: false,
      message: 'No active goal found',
    });
    await expect(service.getPlan('user_1', today)).resolves.toMatchObject({
      entries: [],
      forecastPaused: true,
      forecast: null,
      balanceIssues: ['No active goal found'],
    });
  });

  it('creates an owned entry and rejects a blank name or foreign goal', async () => {
    prisma.plan.upsert.mockResolvedValue({ id: 'plan_1' });
    prisma.planEntry.create.mockResolvedValue(stored);
    await expect(
      service.createEntry('user_1', {
        kind: 'repayment',
        name: '  Loan  ',
        amountKobo: 5_000_000,
        dueOn: '2027-02-16',
        cadence: 'one_off',
      }),
    ).resolves.toMatchObject({ name: 'Loan', amountKobo: 5_000_000 });

    await expect(
      service.createEntry('user_1', {
        kind: 'repayment',
        name: '   ',
        amountKobo: 5_000_000,
        dueOn: '2027-02-16',
        cadence: 'one_off',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    prisma.goal.findFirst.mockResolvedValue(null);
    await expect(
      service.createEntry('user_1', {
        kind: 'goal',
        name: 'Rent',
        amountKobo: 1,
        dueOn: '2027-02-16',
        cadence: 'one_off',
        goalId: 'other',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    await expect(
      service.createEntry('user_1', {
        kind: 'essential',
        name: 'Food',
        amountKobo: 1,
        dueOn: '2027-02-30',
        cadence: 'one_off',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createEntry('user_1', {
        kind: 'essential',
        name: 'Food',
        amountKobo: 1,
        dueOn: '2027-02-16',
        startsOn: '2027-02-16',
        cadence: 'monthly',
        endsOn: '2027-02-01',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createEntry('user_1', {
        kind: 'bill' as never,
        name: 'Food',
        amountKobo: 1,
        dueOn: '2027-02-16',
        cadence: 'one_off',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createEntry('user_1', {
        kind: 'essential',
        name: 'Food',
        amountKobo: 1,
        dueOn: '2027-02-16',
        cadence: 'weekly' as never,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createEntry('user_1', {
        kind: 'essential',
        name: 'Food',
        amountKobo: 1.5,
        dueOn: '2027-02-16',
        cadence: 'one_off',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createEntry('user_1', {
        kind: 'essential',
        name: 'Food',
        amountKobo: 1,
        dueOn: '2027-02-16',
        cadence: 'monthly',
        endsOn: '2027-02-30',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    prisma.goal.findFirst.mockResolvedValue({ id: 'goal_1' });
    prisma.planEntry.create.mockResolvedValue({ ...stored, goalId: 'goal_1' });
    await expect(
      service.createEntry('user_1', {
        kind: 'goal',
        name: 'Rent',
        amountKobo: 1,
        dueOn: '2027-02-16',
        cadence: 'one_off',
        goalId: 'goal_1',
      }),
    ).resolves.toMatchObject({ goalId: 'goal_1' });
  });

  it('computes a forecast from the dashboard snapshot when balances are reconciled', async () => {
    prisma.plan.findUnique.mockResolvedValue({
      updatedAt: today,
      entries: [stored],
    });
    dashboard.getStability.mockResolvedValue({
      ok: true,
      balanceIssues: [],
      goal: {
        name: 'School fees',
        dueDate: '2027-02-08T12:00:00.000Z',
        amountTotalKobo: 9_000_000,
      },
      metrics: {
        remainingObligationKobo: 9_000_000,
        estimatedBalanceKobo: 24_000_000,
        goalSavedKobo: 0,
        safeToSpendKobo: 15_000_000,
        cashShortfallKobo: 0,
      },
    });

    const plan = await service.getPlan('user_1', today);
    expect(plan.forecastPaused).toBe(false);
    expect(plan.forecast?.calculationVersion).toBe('cash-flow-preview-v2');
    expect(plan.occurrences).toEqual([
      expect.objectContaining({ name: 'Loan', date: '2027-02-16' }),
    ]);
  });

  it('explains a gap change after a matched payment and forwards match writes', async () => {
    prisma.plan.findUnique.mockResolvedValue({
      updatedAt: today,
      entries: [stored],
    });
    dashboard.getStability.mockResolvedValue({
      ok: true,
      balanceIssues: [],
      goal: {
        name: 'School fees',
        dueDate: '2027-02-08T12:00:00.000Z',
        amountTotalKobo: 9_000_000,
      },
      metrics: {
        remainingObligationKobo: 9_000_000,
        estimatedBalanceKobo: 10_000_000,
        goalSavedKobo: 0,
      },
    });
    planCash.snapshot.mockResolvedValue({
      ...cashSnapshot,
      unmatchedOccurrences: [],
      matches: [
        {
          id: 'match_1',
          transactionId: 'txn_1',
          planEntryId: 'entry_1',
          occurrenceOn: '2027-02-16',
          source: 'auto',
        },
      ],
    });
    planCash.confirmMatch.mockResolvedValue({ id: 'match_1' });
    planCash.skipMatch.mockResolvedValue({ ok: true });
    planCash.unmatch.mockResolvedValue({ ok: true, id: 'match_1' });

    const plan = await service.getPlan('user_1', today);
    expect(plan.gapChange?.explanation).toMatch(/Loan/);
    await expect(
      service.confirmMatch('user_1', {
        transactionId: 'txn_1',
        planEntryId: 'entry_1',
        occurrenceOn: '2027-02-16',
      }),
    ).resolves.toEqual({ id: 'match_1' });
    await expect(
      service.skipMatch('user_1', {
        transactionId: 'txn_1',
        planEntryId: 'entry_1',
        occurrenceOn: '2027-02-16',
      }),
    ).resolves.toEqual({ ok: true });
    await expect(service.unmatch('user_1', 'match_1')).resolves.toEqual({
      ok: true,
      id: 'match_1',
    });
  });

  it('updates and deletes an owned entry', async () => {
    prisma.planEntry.findFirst.mockResolvedValue(stored);
    prisma.planEntry.update.mockResolvedValue({ ...stored, name: 'Car loan' });
    prisma.plan.update.mockResolvedValue({});
    prisma.planEntry.delete.mockResolvedValue(stored);

    await expect(
      service.updateEntry('user_1', 'entry_1', { name: 'Car loan' }),
    ).resolves.toMatchObject({ name: 'Car loan' });
    await expect(service.deleteEntry('user_1', 'entry_1')).resolves.toEqual({
      ok: true,
      id: 'entry_1',
    });
  });

  it('hides another customer entry behind not found on update and delete', async () => {
    prisma.planEntry.findFirst.mockResolvedValue(null);
    await expect(
      service.updateEntry('user_1', 'entry_1', {}),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.updateEntry('user_1', 'missing', { name: 'Loan' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      service.deleteEntry('user_1', 'missing'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.planEntry.findFirst).toHaveBeenCalledWith({
      where: { id: 'missing', userId: 'user_1' },
    });
  });
});
