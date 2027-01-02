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
    planPaymentMatch: { updateMany: jest.fn() },
    goal: { findFirst: jest.fn(), update: jest.fn() },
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

  it('forecasts saved commitments when there is no active goal', async () => {
    prisma.plan.findUnique.mockResolvedValue(null);
    dashboard.getStability.mockResolvedValue({
      ok: true,
      goal: null,
      balanceIssues: [],
      metrics: {
        remainingObligationKobo: 0,
        estimatedBalanceKobo: 8_000_000,
        goalSavedKobo: 0,
      },
    });
    await expect(service.getPlan('user_1', today)).resolves.toMatchObject({
      entries: [],
      forecastPaused: false,
      balanceIssues: [],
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

  it('moves only the current one-off payment link when rescheduling a bill', async () => {
    const dueOn = new Date('2027-02-17T00:00:00.000Z');
    prisma.planEntry.findFirst.mockResolvedValue(stored);
    prisma.planEntry.update.mockResolvedValue({ ...stored, dueOn });
    await service.updateEntry(stored.userId, stored.id, {
      dueOn: '2027-02-17',
    });
    expect(prisma.planPaymentMatch.updateMany).toHaveBeenCalledWith({
      where: {
        userId: stored.userId,
        planEntryId: stored.id,
        occurrenceOn: stored.dueOn,
      },
      data: { occurrenceOn: dueOn },
    });
  });

  it('does not move instalment links when editing a recurring schedule', async () => {
    const recurring = { ...stored, cadence: 'biweekly' };
    prisma.planEntry.findFirst.mockResolvedValue(recurring);
    prisma.planEntry.update.mockResolvedValue(recurring);
    await service.updateEntry(stored.userId, stored.id, {
      dueOn: '2027-02-17',
    });
    expect(prisma.planPaymentMatch.updateMany).not.toHaveBeenCalled();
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

  it('previews recovery and applies pause, trim, and purchase-limit options', async () => {
    prisma.plan.findUnique.mockResolvedValue({
      updatedAt: today,
      entries: [stored],
    });
    dashboard.getStability.mockResolvedValue({
      ok: true,
      goal: {
        name: 'School fees',
        dueDate: '2027-02-08T00:00:00.000Z',
        amountTotalKobo: 9_000_000,
        id: 'goal_1',
      },
      balanceIssues: [],
      metrics: {
        remainingObligationKobo: 9_000_000,
        estimatedBalanceKobo: 12_000_000,
        goalSavedKobo: 0,
      },
    });
    const preview = await service.previewRecovery(
      'user_1',
      { kind: 'existing_shortfall' },
      today,
    );
    expect(preview.options.length).toBeGreaterThan(0);

    prisma.planEntry.findFirst.mockResolvedValue(stored);
    prisma.planEntry.update.mockResolvedValue(stored);
    prisma.plan.update.mockResolvedValue({});
    prisma.planEntry.delete.mockResolvedValue(stored);
    const pause = preview.options.find((option) => option.kind === 'pause');
    if (pause) {
      await expect(
        service.applyRecovery(
          'user_1',
          { optionId: pause.id, kind: 'existing_shortfall' },
          today,
        ),
      ).resolves.toMatchObject({ ok: true });
    }
    const trim = preview.options.find((option) => option.kind === 'trim');
    if (trim) {
      await expect(
        service.applyRecovery(
          'user_1',
          { optionId: trim.id, kind: 'existing_shortfall' },
          today,
        ),
      ).resolves.toMatchObject({ ok: true });
    }
    const purchase = preview.options.find(
      (option) => option.kind === 'purchase_limit',
    );
    if (purchase) {
      await expect(
        service.applyRecovery(
          'user_1',
          { optionId: purchase.id, kind: 'existing_shortfall' },
          today,
        ),
      ).resolves.toMatchObject({ ok: true });
    }
    await expect(
      service.applyRecovery(
        'user_1',
        { optionId: 'missing', kind: 'existing_shortfall' },
        today,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    const reschedule = preview.options.find(
      (option) => option.kind === 'reschedule',
    );
    if (reschedule) {
      await expect(
        service.applyRecovery(
          'user_1',
          { optionId: reschedule.id, kind: 'existing_shortfall' },
          today,
        ),
      ).resolves.toMatchObject({ ok: true });
    }
    prisma.goal.update.mockResolvedValue({});
    const shift = preview.options.find(
      (option) => option.kind === 'shift_target',
    );
    if (shift) {
      await expect(
        service.applyRecovery(
          'user_1',
          { optionId: shift.id, kind: 'existing_shortfall' },
          today,
        ),
      ).resolves.toMatchObject({ ok: true });
    }

    prisma.planEntry.findFirst.mockResolvedValue({
      ...stored,
      cadence: 'monthly',
    });
    const pauseMonthly = preview.options.find(
      (option) => option.kind === 'pause',
    );
    if (pauseMonthly) {
      await service.applyRecovery(
        'user_1',
        { optionId: pauseMonthly.id, kind: 'existing_shortfall' },
        today,
      );
    }
    prisma.planEntry.findFirst.mockResolvedValue(null);
    if (pauseMonthly) {
      await expect(
        service.applyRecovery(
          'user_1',
          { optionId: pauseMonthly.id, kind: 'existing_shortfall' },
          today,
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
    }
  });

  it('ends a monthly series from the paused date and refuses recurring reschedule', async () => {
    const monthly = {
      ...stored,
      cadence: 'monthly' as const,
      startsOn: new Date('2026-01-01T00:00:00.000Z'),
      dueOn: new Date('2026-01-01T00:00:00.000Z'),
      name: 'Rent',
    };
    const rent = (occurrenceOn: string) => ({
      entryId: 'entry_1',
      kind: 'essential' as const,
      name: 'Rent',
      amountKobo: 2_000_000,
      date: occurrenceOn,
      occurrenceOn,
      overdue: false,
    });
    prisma.plan.findUnique.mockResolvedValue({
      updatedAt: today,
      entries: [monthly],
    });
    dashboard.getStability.mockResolvedValue({
      ok: true,
      goal: null,
      balanceIssues: [],
      metrics: {
        remainingObligationKobo: 0,
        estimatedBalanceKobo: 1_500_000,
        goalSavedKobo: 0,
      },
    });
    planCash.snapshot.mockResolvedValue({
      unmatchedOccurrences: [
        rent('2027-02-01'),
        rent('2027-03-01'),
        rent('2027-04-01'),
      ],
      occurrences: [rent('2027-02-01'), rent('2027-03-01'), rent('2027-04-01')],
      matches: [],
      matchSuggestions: [],
      horizonEnd: '2027-05-02',
    });
    prisma.planEntry.findFirst.mockResolvedValue(monthly);
    prisma.planEntry.update.mockResolvedValue(monthly);
    prisma.plan.update.mockResolvedValue({});

    const applied = await service.applyRecovery(
      'user_1',
      { optionId: 'pause:entry_1:2027-02-01', kind: 'existing_shortfall' },
      today,
    );
    expect(applied).toMatchObject({ ok: true });
    const updateCalls = prisma.planEntry.update.mock.calls as Array<
      [{ data?: { endsOn?: Date } }]
    >;
    expect(updateCalls[0]?.[0].data?.endsOn).toEqual(
      new Date('2027-01-31T00:00:00.000Z'),
    );
    expect(prisma.planEntry.delete).not.toHaveBeenCalled();

    await expect(
      service.applyRecovery(
        'user_1',
        {
          optionId: 'reschedule:entry_1:2027-02-01',
          kind: 'existing_shortfall',
        },
        today,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects recovery when the forecast is paused', async () => {
    prisma.plan.findUnique.mockResolvedValue(null);
    dashboard.getStability.mockResolvedValue({
      ok: true,
      goal: null,
      balanceIssues: ['Check balances'],
      metrics: {
        remainingObligationKobo: 0,
        estimatedBalanceKobo: 0,
        goalSavedKobo: 0,
      },
    });
    await expect(
      service.previewRecovery('user_1', { kind: 'existing_shortfall' }, today),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects an incomplete recovery scenario', async () => {
    prisma.plan.findUnique.mockResolvedValue({
      updatedAt: today,
      entries: [],
    });
    dashboard.getStability.mockResolvedValue({
      ok: true,
      goal: null,
      balanceIssues: [],
      metrics: {
        remainingObligationKobo: 0,
        estimatedBalanceKobo: 8_000_000,
        goalSavedKobo: 0,
      },
    });
    await expect(
      service.previewRecovery('user_1', { kind: 'missed_income' }, today),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
