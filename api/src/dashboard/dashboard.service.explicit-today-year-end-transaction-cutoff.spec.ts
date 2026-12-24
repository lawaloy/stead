import { dashboardPrisma } from '../../test/support/dashboard-prisma';
import { Test, TestingModule } from '@nestjs/testing';
import { DashboardService } from './dashboard.service';
import { PlanCashService } from '../plans/plan-cash.service';
import { PrismaService } from '../prisma/prisma.service';

describe('DashboardService explicit today year-end transaction cutoff', () => {
  let service: DashboardService;
  let prisma: {
    goal: { findFirst: jest.Mock };
    transaction: { findMany: jest.Mock };
  };

  const createdAt = new Date('2026-01-01T00:00:00.000Z');
  const dueDate = new Date('2027-01-31T00:00:00.000Z');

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

  it('cuts off at the next UTC year after a 31 Dec morning refresh, not wall-clock January', async () => {
    // Distinct from UTC midnight / morning / noon / evening on 30 Jan
    // (all lt 2026-01-31) and from Lagos WAT midnight on 30 Jan (lt
    // 2026-01-30). Mobile records calendar dates at noon UTC. After
    // #979, a 2026-12-31T08:00:00.000Z refresh must still include
    // today's noon entries and must not count 2027-01-01 pay.
    // setUTCHours(24) must roll both the month and the year. Using the
    // supplied morning as `lt` drops today's noon salary; adding 24
    // hours would query lt 2027-01-01T08:00:00.000Z and include 1 Jan
    // midnight stamps; using wall-clock tomorrow would drop 364 days
    // of history when the caller supplies 2026-12-31.
    await service.getStability('user_1', new Date('2026-12-31T08:00:00.000Z'));

    expect(prisma.transaction.findMany).toHaveBeenCalledWith({
      where: {
        userId: 'user_1',
        occurredAt: { lt: new Date('2027-01-01T00:00:00.000Z') },
      },
    });
  });
});
