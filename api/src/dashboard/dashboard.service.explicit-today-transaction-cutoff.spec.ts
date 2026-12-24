import { dashboardPrisma } from '../../test/support/dashboard-prisma';
import { Test, TestingModule } from '@nestjs/testing';
import { DashboardService } from './dashboard.service';
import { PlanCashService } from '../plans/plan-cash.service';
import { PrismaService } from '../prisma/prisma.service';

describe('DashboardService explicit today transaction cutoff', () => {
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

  it('cuts off future ledger dates using the caller-supplied morning, not wall-clock time', async () => {
    // Distinct from remaining-day math on an explicit today, and from the
    // default-clock cutoff (wall-clock 2026-01-01 → lt 2026-01-02). Mobile
    // records calendar dates at noon UTC. After #979, a morning refresh
    // must still include today's noon entries and must not count the next
    // day's pay. Using wall-clock tomorrow would drop 29 days of history
    // when the caller supplies 2026-01-30; using the morning instant as
    // `lt` would drop today's noon salary.
    await service.getStability('user_1', new Date('2026-01-30T08:00:00.000Z'));

    expect(prisma.transaction.findMany).toHaveBeenCalledWith({
      where: {
        userId: 'user_1',
        occurredAt: { lt: new Date('2026-01-31T00:00:00.000Z') },
      },
    });
  });
});
