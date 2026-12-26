import { dashboardPrisma } from '../../test/support/dashboard-prisma';
import { Test, TestingModule } from '@nestjs/testing';
import { DashboardService } from './dashboard.service';
import { PlanCashService } from '../plans/plan-cash.service';
import { PrismaService } from '../prisma/prisma.service';

describe('DashboardService explicit today DST spring-forward transaction cutoff', () => {
  let service: DashboardService;
  let prisma: {
    goal: { findFirst: jest.Mock };
    transaction: { findMany: jest.Mock };
  };

  const createdAt = new Date('2026-01-01T00:00:00.000Z');
  const dueDate = new Date('2026-03-31T00:00:00.000Z');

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

  it('cuts off at the next UTC midnight after a US spring-forward morning, not local DST', async () => {
    // Distinct from UTC midnight / morning / noon / evening on 30 Jan
    // (all lt 2026-01-31), from Lagos WAT midnight on 30 Jan (lt
    // 2026-01-30), and from year-end morning 2026-12-31T08:00:00.000Z
    // (lt 2027-01-01). After #976, API unit tests run in
    // America/Chicago. 2026-03-08 is that zone's spring-forward: clocks
    // skip 02:00 CST. 2026-03-08T08:00:00.000Z is 02:00 CST, the missing
    // local hour. setUTCHours(24) must still land on
    // 2026-03-09T00:00:00.000Z. Using local setHours(24) would query
    // lt 2026-03-09T05:00:00.000Z (midnight CDT) and include 9 Mar
    // midnight stamps; adding 24 hours would query lt
    // 2026-03-09T08:00:00.000Z. Mobile records calendar dates at noon
    // UTC. After #979, a morning refresh must still include today's
    // noon entries and must not count the next UTC day's pay.
    await service.getStability('user_1', new Date('2026-03-08T08:00:00.000Z'));

    expect(prisma.transaction.findMany).toHaveBeenCalledWith({
      where: {
        userId: 'user_1',
        occurredAt: { lt: new Date('2026-03-09T00:00:00.000Z') },
      },
    });
  });
});
