import { Prisma } from '@prisma/client';
import { dashboardPrisma } from '../../test/support/dashboard-prisma';
import { Test, TestingModule } from '@nestjs/testing';
import { DashboardService } from './dashboard.service';
import { PlanCashService } from '../plans/plan-cash.service';
import { PrismaService } from '../prisma/prisma.service';

describe('DashboardService', () => {
  let service: DashboardService;
  let prisma: {
    goal: {
      findFirst: jest.Mock;
    };
    transaction: {
      findMany: jest.Mock;
    };
  };

  const createdAt = new Date('2026-01-01T00:00:00.000Z');
  const dueDate = new Date('2026-02-14T00:00:00.000Z');

  beforeEach(async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-01-15T00:00:00.000Z'));

    prisma = {
      goal: {
        findFirst: jest.fn(),
      },
      transaction: {
        findMany: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DashboardService,
        PlanCashService,
        {
          provide: PrismaService,
          useValue: dashboardPrisma(prisma),
        },
      ],
    }).compile();

    service = module.get<DashboardService>(DashboardService);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('reopens a rolled-back snapshot once, without retrying other errors', async () => {
    const conflict = new Prisma.PrismaClientKnownRequestError(
      'concurrent write',
      { code: 'P2034', clientVersion: 'test' },
    );
    const expected = { ok: false, message: 'example' };
    const transaction = jest
      .fn()
      .mockRejectedValueOnce(conflict)
      .mockResolvedValueOnce(expected);
    const dashboard = new DashboardService(
      { $transaction: transaction } as unknown as PrismaService,
      {} as PlanCashService,
    );
    await expect(dashboard.getStability('user_1')).resolves.toBe(expected);
    expect(transaction).toHaveBeenCalledTimes(2);
    transaction.mockReset().mockRejectedValue(conflict);
    await expect(dashboard.getStability('user_1')).rejects.toBe(conflict);
    expect(transaction).toHaveBeenCalledTimes(2);
    for (const error of [
      new Error('offline'),
      new Prisma.PrismaClientKnownRequestError('different failure', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    ]) {
      transaction.mockReset().mockRejectedValue(error);
      await expect(dashboard.getStability('user_1')).rejects.toBe(error);
      expect(transaction).toHaveBeenCalledTimes(1);
    }
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('returns commitment-aware spending guidance when no goal is active', async () => {
    prisma.goal.findFirst.mockResolvedValue(null);
    prisma.transaction.findMany.mockResolvedValue([]);

    await expect(service.getStability('user_1')).resolves.toMatchObject({
      ok: true,
      goal: null,
      metrics: {
        goalSavedKobo: 0,
        remainingObligationKobo: 0,
        cashShortfallKobo: 0,
      },
    });
    expect(prisma.goal.findFirst).toHaveBeenCalledWith({
      where: { userId: 'user_1', isActive: true },
      orderBy: { createdAt: 'desc' },
    });
    expect(prisma.transaction.findMany).toHaveBeenCalled();
  });

  it('aggregates user transactions into goal and stability metrics', async () => {
    prisma.goal.findFirst.mockResolvedValue({
      id: 'goal_1',
      userId: 'user_1',
      name: 'School fees',
      amountTotalKobo: 500_000n,
      dueDate,
      monthlyIncomeKobo: 400_000n,
      isActive: true,
      createdAt,
    });
    prisma.transaction.findMany.mockResolvedValue([
      {
        occurredAt: createdAt,
        amountKobo: 200_000n,
        direction: 'in',
        goalId: 'goal_1',
      },
      {
        occurredAt: createdAt,
        amountKobo: 50_000n,
        direction: 'out',
        goalId: 'goal_1',
      },
      {
        occurredAt: createdAt,
        amountKobo: 30_000n,
        direction: 'in',
        goalId: 'goal_2',
      },
      {
        occurredAt: createdAt,
        amountKobo: 20_000n,
        direction: 'out',
        goalId: null,
      },
    ]);

    const result = await service.getStability('user_1');

    expect(prisma.transaction.findMany).toHaveBeenCalledWith({
      where: {
        userId: 'user_1',
        occurredAt: { lt: new Date('2026-01-16T00:00:00.000Z') },
      },
    });
    expect(result).toEqual({
      ok: true,
      balanceIssues: expect.arrayContaining([
        expect.stringContaining('Add an account'),
      ]) as unknown,
      checkedThrough: null,
      unassignedKobo: expect.any(Number) as unknown,
      goal: {
        id: 'goal_1',
        name: 'School fees',
        amountTotalKobo: 500_000,
        dueDate: dueDate.toISOString(),
        monthlyIncomeKobo: 400_000,
      },
      metrics: {
        daysRemaining: 30,
        remainingObligationKobo: 350_000,
        readinessPct: 30,
        paceRequiredMonthlyKobo: 350_000,
        safeToSpendKobo: 0,
        cashShortfallKobo: 340_000,
        stabilityScore: 42,
        status: 'warning',
        goalSavedKobo: 150_000,
        estimatedBalanceKobo: 160_000,
      },
    });
  });

  it('passes null monthly income through to goal and stability metrics', async () => {
    prisma.goal.findFirst.mockResolvedValue({
      id: 'goal_1',
      userId: 'user_1',
      name: 'School fees',
      amountTotalKobo: 500_000n,
      dueDate,
      monthlyIncomeKobo: null,
      isActive: true,
      createdAt,
    });
    prisma.transaction.findMany.mockResolvedValue([
      {
        occurredAt: createdAt,
        amountKobo: 150_000n,
        direction: 'in',
        goalId: 'goal_1',
      },
    ]);

    const result = await service.getStability('user_1');

    expect(result).toMatchObject({
      ok: true,
      goal: {
        id: 'goal_1',
        monthlyIncomeKobo: null,
      },
      metrics: {
        goalSavedKobo: 150_000,
        estimatedBalanceKobo: 150_000,
        status: 'critical',
      },
    });
    if (result.ok) {
      expect(result.goal.monthlyIncomeKobo).toBeNull();
    }
  });

  it('coerces zero monthly income bigint to null for stability scoring', async () => {
    prisma.goal.findFirst.mockResolvedValue({
      id: 'goal_1',
      userId: 'user_1',
      name: 'School fees',
      amountTotalKobo: 500_000n,
      dueDate,
      monthlyIncomeKobo: 0n,
      isActive: true,
      createdAt,
    });
    prisma.transaction.findMany.mockResolvedValue([
      {
        occurredAt: createdAt,
        amountKobo: 150_000n,
        direction: 'in',
        goalId: 'goal_1',
      },
    ]);

    const withZero = await service.getStability('user_1');

    prisma.goal.findFirst.mockResolvedValue({
      id: 'goal_1',
      userId: 'user_1',
      name: 'School fees',
      amountTotalKobo: 500_000n,
      dueDate,
      monthlyIncomeKobo: null,
      isActive: true,
      createdAt,
    });
    const withNull = await service.getStability('user_1');

    expect(withZero).toEqual(withNull);
    if (withZero.ok) {
      expect(withZero.goal.monthlyIncomeKobo).toBeNull();
    }
  });

  it('returns zero balance and saved totals when the ledger is empty', async () => {
    prisma.goal.findFirst.mockResolvedValue({
      id: 'goal_1',
      userId: 'user_1',
      name: 'School fees',
      amountTotalKobo: 500_000n,
      dueDate,
      monthlyIncomeKobo: 400_000n,
      isActive: true,
      createdAt,
    });
    prisma.transaction.findMany.mockResolvedValue([]);

    const result = await service.getStability('user_1');

    expect(result).toMatchObject({
      ok: true,
      metrics: {
        goalSavedKobo: 0,
        estimatedBalanceKobo: 0,
        remainingObligationKobo: 500_000,
        readinessPct: 0,
      },
    });
  });
});
