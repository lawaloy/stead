import { dashboardPrisma } from '../../test/support/dashboard-prisma';
import { Test, TestingModule } from '@nestjs/testing';
import { DashboardService } from './dashboard.service';
import { PlanCashService } from '../plans/plan-cash.service';
import { PrismaService } from '../prisma/prisma.service';

describe('DashboardService explicit today midnight transaction cutoff', () => {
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

  it('cuts off future ledger dates using UTC midnight after a midnight refresh, not the midnight instant', async () => {
    // Distinct from remaining-day math on an explicit today (same
    // 2026-01-30T00:00:00.000Z instant, but that spec never asserts the
    // findMany cutoff), from the morning cutoff (08:00 → lt next UTC
    // midnight), from noon (12:00), and from evening (23:00). Mobile
    // records calendar dates at noon UTC. After #979, a refresh of
    // 2026-01-30T00:00:00.000Z must still include today's noon entries
    // and must not count the next day's pay. Using the supplied midnight
    // as `lt` drops every noon-stamped row for that calendar day because
    // 12:00 is not less than 00:00. Adding 24 hours would query lt
    // 2026-01-31T00:00:00.000Z here by coincidence, so midnight cannot
    // replace the evening case; the morning/noon cases still cannot
    // catch a caller that treats "start of today" as the exclusive
    // cutoff. Using wall-clock tomorrow would drop 29 days of history
    // when the caller supplies 2026-01-30.
    await service.getStability('user_1', new Date('2026-01-30T00:00:00.000Z'));

    expect(prisma.transaction.findMany).toHaveBeenCalledWith({
      where: {
        userId: 'user_1',
        occurredAt: { lt: new Date('2026-01-31T00:00:00.000Z') },
      },
    });
  });
});
