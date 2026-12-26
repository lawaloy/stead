import { dashboardPrisma } from '../../test/support/dashboard-prisma';
import { Test, TestingModule } from '@nestjs/testing';
import { DashboardService } from './dashboard.service';
import { PlanCashService } from '../plans/plan-cash.service';
import { PrismaService } from '../prisma/prisma.service';

describe('DashboardService explicit today noon transaction cutoff', () => {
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

  it('cuts off future ledger dates using UTC midnight after a noon refresh, not the noon instant', async () => {
    // Distinct from the morning explicit-today cutoff (08:00 → lt
    // 2026-01-31T00:00:00.000Z) and from the evening cutoff (23:00 → the
    // same midnight). Mobile records calendar dates at noon UTC. After
    // #979, a refresh of 2026-01-30T12:00:00.000Z must still include
    // today's noon entries and must not count the next day's pay. Using
    // the supplied noon instant as `lt` would drop today's noon salary
    // because `lt` is exclusive at that stored timestamp. Adding 24
    // hours would query lt 2026-01-31T12:00:00.000Z, which excludes
    // tomorrow's noon only by equality and would still admit an earlier
    // next-day ledger time. Using wall-clock tomorrow would drop 29 days
    // of history when the caller supplies 2026-01-30.
    await service.getStability('user_1', new Date('2026-01-30T12:00:00.000Z'));

    expect(prisma.transaction.findMany).toHaveBeenCalledWith({
      where: {
        userId: 'user_1',
        occurredAt: { lt: new Date('2026-01-31T00:00:00.000Z') },
      },
    });
  });
});
