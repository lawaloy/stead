import { dashboardPrisma } from '../../test/support/dashboard-prisma';
import { Test } from '@nestjs/testing';
import { DashboardService } from './dashboard.service';
import { PlanCashService } from '../plans/plan-cash.service';
import { PrismaService } from '../prisma/prisma.service';

describe('DashboardService without an active goal', () => {
  it('reserves unmatched commitments and leaves goal cash at zero', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2027-02-01T12:00:00.000Z'));
    const prisma = {
      goal: { findFirst: jest.fn().mockResolvedValue(null) },
      transaction: { findMany: jest.fn().mockResolvedValue([]) },
      planEntry: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'food',
            userId: 'user_1',
            planId: 'plan_1',
            kind: 'essential',
            name: 'Essentials',
            amountKobo: 3_000_000n,
            startsOn: new Date('2027-02-01T00:00:00.000Z'),
            dueOn: new Date('2027-02-01T00:00:00.000Z'),
            cadence: 'one_off',
            endsOn: null,
            goalId: null,
            createdAt: new Date('2027-02-01T00:00:00.000Z'),
            updatedAt: new Date('2027-02-01T00:00:00.000Z'),
          },
        ]),
      },
    };
    const module = await Test.createTestingModule({
      providers: [
        DashboardService,
        PlanCashService,
        {
          provide: PrismaService,
          useValue: dashboardPrisma(prisma, [
            {
              id: 'acct_1',
              userId: 'user_1',
              name: 'Wallet',
              currency: 'NGN',
              openingKobo: 10_000_000n,
              openingOn: new Date('2027-02-01T00:00:00.000Z'),
              closingKobo: 10_000_000n,
              checkedOn: new Date('2027-02-01T00:00:00.000Z'),
              coverage: 'complete',
              createdAt: new Date('2027-02-01T00:00:00.000Z'),
              updatedAt: new Date('2027-02-01T00:00:00.000Z'),
            },
          ]),
        },
      ],
    }).compile();
    const service = module.get(DashboardService);
    await expect(service.getStability('user_1')).resolves.toMatchObject({
      ok: true,
      goal: null,
      metrics: {
        estimatedBalanceKobo: 10_000_000,
        safeToSpendKobo: 7_000_000,
        goalSavedKobo: 0,
        remainingObligationKobo: 0,
      },
    });
    jest.useRealTimers();
  });

  it('pauses spending and marks uncovered commitments when balances need attention', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2027-02-01T12:00:00.000Z'));
    const prisma = {
      goal: { findFirst: jest.fn().mockResolvedValue(null) },
      transaction: { findMany: jest.fn().mockResolvedValue([]) },
      planEntry: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'food',
            userId: 'user_1',
            planId: 'plan_1',
            kind: 'essential',
            name: 'Essentials',
            amountKobo: 3_000_000n,
            startsOn: new Date('2027-02-01T00:00:00.000Z'),
            dueOn: new Date('2027-02-01T00:00:00.000Z'),
            cadence: 'one_off',
            endsOn: null,
            goalId: null,
            createdAt: new Date('2027-02-01T00:00:00.000Z'),
            updatedAt: new Date('2027-02-01T00:00:00.000Z'),
          },
        ]),
      },
    };
    const module = await Test.createTestingModule({
      providers: [
        DashboardService,
        PlanCashService,
        {
          provide: PrismaService,
          useValue: dashboardPrisma(prisma, []),
        },
      ],
    }).compile();
    const service = module.get(DashboardService);
    await expect(service.getStability('user_1')).resolves.toMatchObject({
      ok: true,
      goal: null,
      metrics: { safeToSpendKobo: 0 },
    });
    jest.useRealTimers();
  });
});
