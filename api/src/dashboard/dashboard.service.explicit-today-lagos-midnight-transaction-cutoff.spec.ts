import { dashboardPrisma } from '../../test/support/dashboard-prisma';
import { Test, TestingModule } from '@nestjs/testing';
import { DashboardService } from './dashboard.service';
import { PlanCashService } from '../plans/plan-cash.service';
import { PrismaService } from '../prisma/prisma.service';

describe('DashboardService explicit today Lagos midnight transaction cutoff', () => {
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

  it('cuts off at the next UTC midnight after a WAT midnight refresh, not the next Lagos calendar day', async () => {
    // Distinct from UTC midnight (2026-01-30T00:00:00.000Z → lt
    // 2026-01-31T00:00:00.000Z), from morning 08:00, from noon 12:00,
    // and from evening 23:00, all of which stay on the 30 Jan UTC date
    // and therefore share the 31 Jan cutoff. Africa/Lagos is UTC+1
    // year-round. 2026-01-30T00:00:00+01:00 is 2026-01-29T23:00:00.000Z,
    // so setUTCHours(24) lands on 2026-01-30T00:00:00.000Z — the UTC
    // date of the instant, not the Lagos calendar date. Adding 24 hours
    // would query lt 2026-01-30T23:00:00.000Z and include 30 Jan noon
    // stamps; using the Lagos calendar day as UTC would query lt
    // 2026-01-31 and pull in a future UTC day of pay. Mobile records
    // calendar dates at noon UTC. Using wall-clock tomorrow would drop
    // 29 days of history when the caller supplies 2026-01-30.
    await service.getStability('user_1', new Date('2026-01-30T00:00:00+01:00'));

    expect(prisma.transaction.findMany).toHaveBeenCalledWith({
      where: {
        userId: 'user_1',
        occurredAt: { lt: new Date('2026-01-30T00:00:00.000Z') },
      },
    });
  });
});
