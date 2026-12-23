import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { DataRetentionService } from './data-retention.service';

describe('DataRetentionService unlinked-only purge', () => {
  const now = new Date('2026-12-04T12:00:00.000Z');
  const cutoff = new Date('2026-11-04T12:00:00.000Z');
  let tx: {
    $queryRaw: jest.Mock;
    user: { findMany: jest.Mock; deleteMany: jest.Mock };
    otpCode: { findMany: jest.Mock; deleteMany: jest.Mock };
    notificationJob: { deleteMany: jest.Mock };
    authEvent: { findMany: jest.Mock; deleteMany: jest.Mock };
  };
  let prisma: { $transaction: jest.Mock };

  beforeEach(() => {
    tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ acquired: true }]),
      user: {
        findMany: jest.fn().mockResolvedValue([]),
        deleteMany: jest.fn(),
      },
      otpCode: {
        findMany: jest.fn(),
        deleteMany: jest.fn(),
      },
      notificationJob: { deleteMany: jest.fn() },
      authEvent: {
        findMany: jest.fn(),
        deleteMany: jest.fn().mockResolvedValue({ count: 4 }),
      },
    };
    prisma = {
      $transaction: jest.fn((run: (client: typeof tx) => unknown) => run(tx)),
    };
  });

  it('still deletes unlinked auth events when there are no abandoned sign-ups', async () => {
    // Distinct from lock-skip (no deletes) and from candidates filtered by
    // recent phone activity. Rate-limited requests never attach to an
    // account; if this delete moved inside the candidate block they would
    // accumulate forever on a healthy instance with no abandoned sign-ups.
    const service = new DataRetentionService(
      prisma as unknown as PrismaService,
      { get: jest.fn() } as unknown as ConfigService,
    );

    await expect(service.purgeExpired(now)).resolves.toEqual({
      skipped: false,
      abandonedSignups: 0,
      otpCodes: 0,
      authEvents: 4,
      notificationJobs: 0,
    });
    expect(tx.authEvent.findMany).not.toHaveBeenCalled();
    expect(tx.user.deleteMany).not.toHaveBeenCalled();
    expect(tx.otpCode.deleteMany).not.toHaveBeenCalled();
    expect(tx.notificationJob.deleteMany).not.toHaveBeenCalled();
    expect(tx.authEvent.deleteMany).toHaveBeenCalledTimes(1);
    expect(tx.authEvent.deleteMany).toHaveBeenCalledWith({
      where: { userId: null, createdAt: { lt: cutoff } },
    });
  });
});
