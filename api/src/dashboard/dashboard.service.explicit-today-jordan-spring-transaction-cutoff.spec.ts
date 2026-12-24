import { dashboardPrisma } from '../../test/support/dashboard-prisma';
import { Test, TestingModule } from '@nestjs/testing';
import { DashboardService } from './dashboard.service';
import { PlanCashService } from '../plans/plan-cash.service';
import { PrismaService } from '../prisma/prisma.service';

describe('DashboardService explicit today Jordan spring-forward transaction cutoff', () => {
  let service: DashboardService;
  let prisma: {
    goal: { findFirst: jest.Mock };
    transaction: { findMany: jest.Mock };
  };

  const createdAt = new Date('2026-01-01T00:00:00.000Z');
  const dueDate = new Date('2026-11-30T00:00:00.000Z');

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

  it('cuts off at the next UTC midnight after a Jordan EEST spring-forward morning, not local CST', async () => {
    // Distinct from UTC midnight / morning / noon / evening on 30 Jan
    // (all lt 2026-01-31), from Lagos WAT midnight on 30 Jan (lt
    // 2026-01-30), from year-end morning 2026-12-31T08:00:00.000Z (lt
    // 2027-01-01), from US spring-forward morning
    // 2026-03-08T08:00:00.000Z (lt 2026-03-09), from US fall-back morning
    // 2026-11-01T08:00:00.000Z (lt 2026-11-02), from UK/EU spring-forward
    // morning 2026-03-29T08:00:00.000Z (lt 2026-03-30), from UK/EU
    // fall-back morning 2026-10-25T08:00:00.000Z (lt 2026-10-26), from
    // Australia AEDT spring-forward morning 2026-10-04T08:00:00.000Z
    // (lt 2026-10-05), from Australia AEST fall-back morning
    // 2026-04-05T08:00:00.000Z (lt 2026-04-06), from New Zealand NZDT
    // spring-forward morning 2026-09-27T08:00:00.000Z (lt 2026-09-28),
    // from Chile CLST spring-forward morning 2026-09-05T08:00:00.000Z
    // (lt 2026-09-06), from Chile CLT fall-back morning
    // 2026-04-04T08:00:00.000Z (lt 2026-04-05), from Egypt EEST
    // spring-forward morning 2026-04-24T08:00:00.000Z (lt 2026-04-25),
    // from Egypt EEST fall-back morning 2026-10-30T08:00:00.000Z (lt
    // 2026-10-31), from Israel IDT spring-forward morning
    // 2026-03-27T08:00:00.000Z (lt 2026-03-28), and from leap-day morning
    // 2028-02-29T08:00:00.000Z (lt 2028-03-01). After #976, API unit
    // tests run in America/Chicago. 2026-02-27 is Jordan's EEST
    // spring-forward (last Friday of February); Chicago is still CST
    // (UTC-6) until 8 Mar, while the US/UK/EU/Israel springs are still
    // weeks away. 2026-02-27T08:00:00.000Z is 02:00 CST.
    // setUTCHours(24) must still land on 2026-02-28T00:00:00.000Z.
    // Using local setHours(24) would query lt 2026-02-28T06:00:00.000Z
    // (midnight CST) and include 28 Feb midnight stamps; adding 24
    // hours would query lt 2026-02-28T08:00:00.000Z. The US, Israel, and
    // UK/EU spring-forward cases cannot catch this: those mornings are
    // 8 Mar, 27 Mar, and 29 Mar, not this February Friday, and Chicago
    // is already CDT on those dates. Mobile records calendar dates at
    // noon UTC. After #979, a morning refresh must still include today's
    // noon entries and must not count the next UTC day's pay.
    await service.getStability('user_1', new Date('2026-02-27T08:00:00.000Z'));

    expect(prisma.transaction.findMany).toHaveBeenCalledWith({
      where: {
        userId: 'user_1',
        occurredAt: { lt: new Date('2026-02-28T00:00:00.000Z') },
      },
    });
  });
});
