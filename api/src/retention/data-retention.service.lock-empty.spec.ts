import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { DataRetentionService } from './data-retention.service';

describe('DataRetentionService missing lock row', () => {
  const now = new Date('2026-12-04T12:00:00.000Z');
  let tx: {
    $queryRaw: jest.Mock;
    user: { findMany: jest.Mock; deleteMany: jest.Mock };
    otpCode: { findMany: jest.Mock; deleteMany: jest.Mock };
    notificationJob: { deleteMany: jest.Mock };
    authEvent: { findMany: jest.Mock; deleteMany: jest.Mock };
  };
  let prisma: { $transaction: jest.Mock };

  const build = () =>
    new DataRetentionService(
      prisma as unknown as PrismaService,
      { get: jest.fn() } as unknown as ConfigService,
    );

  beforeEach(() => {
    tx = {
      $queryRaw: jest.fn(),
      user: {
        findMany: jest.fn().mockResolvedValue([]),
        deleteMany: jest.fn(),
      },
      otpCode: {
        findMany: jest.fn(),
        deleteMany: jest.fn(),
      },
      notificationJob: { deleteMany: jest.fn() },
      authEvent: { findMany: jest.fn(), deleteMany: jest.fn() },
    };
    prisma = {
      $transaction: jest.fn((run: (client: typeof tx) => unknown) => run(tx)),
    };
  });

  it('skips without deleting when the lock query returns no row', async () => {
    // Distinct from acquired: false, an explicit denial. An empty result
    // still must not throw: otherwise the scheduler records error and the
    // replica looks dead after the 3 h silence window.
    tx.$queryRaw.mockResolvedValueOnce([]);

    await expect(build().purgeExpired(now)).resolves.toEqual({
      skipped: true,
      abandonedSignups: 0,
      otpCodes: 0,
      authEvents: 0,
      notificationJobs: 0,
    });
    expect(tx.user.findMany).not.toHaveBeenCalled();
    expect(tx.user.deleteMany).not.toHaveBeenCalled();
    expect(tx.authEvent.deleteMany).not.toHaveBeenCalled();
  });
});
