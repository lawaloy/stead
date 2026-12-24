import { dashboardPrisma } from '../../test/support/dashboard-prisma';
import { Test, TestingModule } from '@nestjs/testing';
import { DashboardService } from './dashboard.service';
import { PlanCashService } from '../plans/plan-cash.service';
import { PrismaService } from '../prisma/prisma.service';

describe('DashboardService explicit today evening transaction cutoff', () => {
  let service: DashboardService;
  let prisma: {
    goal: { findFirst: jest.Mock };
    transaction: { findMany: jest.Mock };
  };

  const createdAt = new Date('2026-01-01T00:00:00.000Z');
  const dueDate = new Date('2026-01-31T00:00:00.000Z');

  beforeEach(async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-01-01T08:00:00.000Z'));

    prisma = {
      goal: { findFirst: jest.fn() },
      transaction: { findMany: jest.fn() },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DashboardService,
        PlanCashService,
        { provide: PrismaService, useValue: dashboardPrisma(prisma) },
      ],
    }).compile();

    service = module.get<DashboardService>(DashboardService);

    prisma.goal.findFirst.mockResolvedValue({
      id: 'goal_1',
      userId: 'user_1',
      name: 'School fees',
      amountTotalKobo: 300_000n,
      dueDate,
      monthlyIncomeKobo: 400_000n,
      isActive: true,
      createdAt,
    });
    prisma.transaction.findMany.mockResolvedValue([]);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('cuts off future ledger dates using UTC midnight after an evening refresh, not today plus 24 hours', async () => {
    // Distinct from the morning explicit-today cutoff (08:00 → lt
    // 2026-01-31T00:00:00.000Z) and from remaining-day math on explicit
    // today. Mobile records calendar dates at noon UTC. After #979, an
    // evening refresh of 2026-01-30T23:00:00.000Z must still include
    // today's noon entries and must not count the next day's pay. Adding
    // 24 hours to the supplied instant would query lt
    // 2026-01-31T23:00:00.000Z and pull in 2026-01-31T12:00:00.000Z
    // salary. The morning case cannot catch that: 08:00 plus 24 hours is
    // still before noon. Using wall-clock tomorrow would drop 29 days of
    // history when the caller supplies 2026-01-30.
    await service.getStability('user_1', new Date('2026-01-30T23:00:00.000Z'));

    expect(prisma.transaction.findMany).toHaveBeenCalledWith({
      where: {
        userId: 'user_1',
        occurredAt: { lt: new Date('2026-01-31T00:00:00.000Z') },
      },
    });
  });
});
