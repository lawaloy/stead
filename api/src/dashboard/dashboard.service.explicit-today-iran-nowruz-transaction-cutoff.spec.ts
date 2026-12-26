import { dashboardPrisma } from '../../test/support/dashboard-prisma';
import { Test, TestingModule } from '@nestjs/testing';
import { DashboardService } from './dashboard.service';
import { PlanCashService } from '../plans/plan-cash.service';
import { PrismaService } from '../prisma/prisma.service';

describe('DashboardService explicit today Iran Nowruz transaction cutoff', () => {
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

  it('cuts off at the next UTC midnight after an Iran Nowruz morning, not local CDT', async () => {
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
    // 2026-03-27T08:00:00.000Z (lt 2026-03-28), from Jordan EEST
    // spring-forward morning 2026-02-27T08:00:00.000Z (lt 2026-02-28),
    // from Fiji FJT fall-back morning 2026-01-18T08:00:00.000Z (lt
    // 2026-01-19), from Morocco WET Ramadan fall-back morning
    // 2026-02-15T08:00:00.000Z (lt 2026-02-16), from Falklands FKT→FKST
    // spring-forward morning 2026-09-06T08:00:00.000Z (lt 2026-09-07),
    // from Palestine EEST spring-forward morning
    // 2026-04-25T08:00:00.000Z (lt 2026-04-26), from Greenland WGST
    // spring-forward morning 2026-03-28T08:00:00.000Z (lt 2026-03-29),
    // and from leap-day morning 2028-02-29T08:00:00.000Z (lt
    // 2028-03-01). After #976, API unit tests run in America/Chicago.
    // 2026-03-21 is Iran Nowruz (Persian New Year). Iran abolished DST
    // in 2022, so this is a unique calendar date between US spring
    // (8 Mar, cutoff lt 9 Mar) and Israel's Friday (27 Mar, cutoff lt
    // 28 Mar). Chicago is already CDT after 8 Mar.
    // 2026-03-21T08:00:00.000Z is 03:00 CDT. setUTCHours(24) must still
    // land on 2026-03-22T00:00:00.000Z. Using local setHours(24) would
    // query lt 2026-03-22T05:00:00.000Z (midnight CDT) and include 22
    // Mar midnight stamps; adding 24 hours would query lt
    // 2026-03-22T08:00:00.000Z. The US 8 Mar and Israel 27 Mar mornings
    // cannot catch this: those cutoffs are lt 2026-03-09 and lt
    // 2026-03-28. A US-spring-only check on this Saturday would drop
    // today's noon stamps; an Israel-Friday-only check would still
    // include 22 Mar midnight stamps. Mobile records calendar dates at
    // noon UTC. After #979, a morning refresh must still include
    // today's noon entries and must not count the next UTC day's pay.
    await service.getStability('user_1', new Date('2026-03-21T08:00:00.000Z'));

    expect(prisma.transaction.findMany).toHaveBeenCalledWith({
      where: {
        userId: 'user_1',
        occurredAt: { lt: new Date('2026-03-22T00:00:00.000Z') },
      },
    });
  });
});
