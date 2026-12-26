import { dashboardPrisma } from '../../test/support/dashboard-prisma';
import { Test, TestingModule } from '@nestjs/testing';
import { DashboardService } from './dashboard.service';
import { PlanCashService } from '../plans/plan-cash.service';
import { PrismaService } from '../prisma/prisma.service';

describe('DashboardService explicit today leap-day transaction cutoff', () => {
  let service: DashboardService;
  let prisma: {
    goal: { findFirst: jest.Mock };
    transaction: { findMany: jest.Mock };
  };

  const createdAt = new Date('2026-01-01T00:00:00.000Z');
  const dueDate = new Date('2028-03-31T00:00:00.000Z');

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

  it('cuts off at the next UTC midnight after a leap-day morning, not 1 Mar local', async () => {
    // Distinct from UTC midnight / morning / noon / evening on 30 Jan
    // (all lt 2026-01-31), from Lagos WAT midnight on 30 Jan (lt
    // 2026-01-30), from year-end morning 2026-12-31T08:00:00.000Z (lt
    // 2027-01-01), and from US spring-forward morning
    // 2026-03-08T08:00:00.000Z (lt 2026-03-09). 2028-02-29 exists only
    // in a leap year. setUTCHours(24) must roll February into
    // 2028-03-01T00:00:00.000Z. Using local setHours(24) in
    // America/Chicago would query lt 2028-03-01T06:00:00.000Z (midnight
    // CST) and include 1 Mar midnight stamps; adding 24 hours would
    // query lt 2028-03-01T08:00:00.000Z; treating February as 28 days
    // would skip today's noon leap-day pay. Mobile records calendar
    // dates at noon UTC. After #979, a morning refresh must still
    // include today's noon entries and must not count the next UTC
    // day's pay.
    await service.getStability('user_1', new Date('2028-02-29T08:00:00.000Z'));

    expect(prisma.transaction.findMany).toHaveBeenCalledWith({
      where: {
        userId: 'user_1',
        occurredAt: { lt: new Date('2028-03-01T00:00:00.000Z') },
      },
    });
  });
});
