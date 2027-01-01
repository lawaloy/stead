import { dashboardPrisma } from '../../test/support/dashboard-prisma';
import { Test, TestingModule } from '@nestjs/testing';
import { DashboardService } from './dashboard.service';
import { PlanCashService } from '../plans/plan-cash.service';
import { PrismaService } from '../prisma/prisma.service';

describe('DashboardService commitment-aware spending', () => {
  it('subtracts unmatched saved commitments, including extra goal entries, from safe-to-spend', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2027-02-01T12:00:00.000Z'));
    const dueDate = new Date('2027-02-08T00:00:00.000Z');
    const prisma = {
      goal: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'goal_1',
          userId: 'user_1',
          name: 'School fees',
          amountTotalKobo: 9_000_000n,
          dueDate,
          monthlyIncomeKobo: null,
          isActive: true,
          createdAt: dueDate,
        }),
      },
      transaction: { findMany: jest.fn().mockResolvedValue([]) },
      planEntry: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'food',
            userId: 'user_1',
            planId: 'plan_1',
            kind: 'essential',
            name: 'Essentials',
            amountKobo: 7_000_000n,
            startsOn: new Date('2027-02-01T00:00:00.000Z'),
            dueOn: new Date('2027-02-01T00:00:00.000Z'),
            cadence: 'one_off',
            endsOn: null,
            goalId: null,
            createdAt: dueDate,
            updatedAt: dueDate,
          },
          {
            id: 'rent-goal',
            userId: 'user_1',
            planId: 'plan_1',
            kind: 'goal',
            name: 'Rent pot',
            amountKobo: 5_000_000n,
            startsOn: new Date('2027-02-10T00:00:00.000Z'),
            dueOn: new Date('2027-02-10T00:00:00.000Z'),
            cadence: 'one_off',
            endsOn: null,
            goalId: null,
            createdAt: dueDate,
            updatedAt: dueDate,
          },
        ]),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DashboardService,
        PlanCashService,
        {
          provide: PrismaService,
          useValue: dashboardPrisma(prisma, [
            {
              id: 'cash',
              userId: 'user_1',
              currency: 'NGN',
              name: 'Bank',
              openingOn: new Date('2027-01-01T00:00:00.000Z'),
              checkedOn: new Date('2027-02-01T00:00:00.000Z'),
              openingKobo: 24_000_000n,
              closingKobo: 24_000_000n,
              coverage: 'complete',
              updatedAt: dueDate,
            },
          ]),
        },
      ],
    }).compile();

    const result = await module
      .get(DashboardService)
      .getStability('user_1', new Date('2027-02-01T12:00:00.000Z'));
    expect(result).toMatchObject({
      ok: true,
      metrics: {
        estimatedBalanceKobo: 24_000_000,
        safeToSpendKobo: 3_000_000,
      },
    });
    jest.useRealTimers();
  });

  it('subtracts an overdue unpaid monthly cycle from you-can-spend', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2027-02-16T12:00:00.000Z'));
    const today = new Date('2027-02-16T12:00:00.000Z');
    const prisma = {
      goal: { findFirst: jest.fn().mockResolvedValue(null) },
      transaction: { findMany: jest.fn().mockResolvedValue([]) },
      planEntry: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'rent',
            userId: 'user_1',
            planId: 'plan_1',
            kind: 'essential',
            name: 'Rent',
            amountKobo: 5_000_000n,
            startsOn: new Date('2027-01-16T00:00:00.000Z'),
            dueOn: new Date('2027-01-16T00:00:00.000Z'),
            cadence: 'monthly',
            endsOn: new Date('2027-02-16T00:00:00.000Z'),
            goalId: null,
            createdAt: today,
            updatedAt: today,
          },
        ]),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DashboardService,
        PlanCashService,
        {
          provide: PrismaService,
          useValue: dashboardPrisma(prisma, [
            {
              id: 'cash',
              userId: 'user_1',
              currency: 'NGN',
              name: 'Bank',
              openingOn: new Date('2027-01-01T00:00:00.000Z'),
              checkedOn: new Date('2027-02-16T00:00:00.000Z'),
              openingKobo: 20_000_000n,
              closingKobo: 20_000_000n,
              coverage: 'complete',
              updatedAt: today,
            },
          ]),
        },
      ],
    }).compile();

    const result = await module
      .get(DashboardService)
      .getStability('user_1', today);
    expect(result).toMatchObject({
      ok: true,
      metrics: {
        estimatedBalanceKobo: 20_000_000,
        safeToSpendKobo: 10_000_000,
      },
    });
    jest.useRealTimers();
  });
});
