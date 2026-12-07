import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { DataRetentionService } from './data-retention.service';

describe('DataRetentionService', () => {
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

  const build = (days?: number) =>
    new DataRetentionService(
      prisma as unknown as PrismaService,
      { get: jest.fn().mockReturnValue(days) } as unknown as ConfigService,
    );

  beforeEach(() => {
    tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ acquired: true }]),
      user: {
        findMany: jest.fn().mockResolvedValue([]),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      otpCode: {
        findMany: jest.fn().mockResolvedValue([{ id: 'otp_1' }]),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      notificationJob: {
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      authEvent: {
        findMany: jest.fn().mockResolvedValue([]),
        deleteMany: jest
          .fn()
          .mockResolvedValueOnce({ count: 2 })
          .mockResolvedValueOnce({ count: 1 }),
      },
    };
    prisma = {
      $transaction: jest.fn((run: (client: typeof tx) => unknown) => run(tx)),
    };
  });

  it('defaults to a 30-day window and honours the configured value', () => {
    expect(build().retentionDays).toBe(30);
    expect(build(45).retentionDays).toBe(45);
  });

  it('skips without reading or deleting when another instance holds the lock', async () => {
    tx.$queryRaw.mockResolvedValueOnce([{ acquired: false }]);

    await expect(build().purgeExpired(now)).resolves.toEqual({
      skipped: true,
      abandonedSignups: 0,
      otpCodes: 0,
      authEvents: 0,
      notificationJobs: 0,
    });
    expect(tx.user.findMany).not.toHaveBeenCalled();
    expect(tx.authEvent.deleteMany).not.toHaveBeenCalled();
  });

  it('deletes abandoned sign-ups child-first, then unlinked events past the cutoff', async () => {
    tx.user.findMany.mockResolvedValue([
      { id: 'user_1', phone: '+2348010000001' },
    ]);

    await expect(build().purgeExpired(now)).resolves.toEqual({
      skipped: false,
      abandonedSignups: 1,
      otpCodes: 1,
      authEvents: 3,
      notificationJobs: 1,
    });

    const [[candidateQuery]] = tx.user.findMany.mock.calls as [
      [{ where: { createdAt: unknown; refreshTokens: unknown }; take: number }],
    ];
    expect(candidateQuery.where.createdAt).toEqual({ lt: cutoff });
    expect(candidateQuery.where.refreshTokens).toEqual({ none: {} });
    expect(candidateQuery.take).toBe(500);
    expect(tx.notificationJob.deleteMany).toHaveBeenCalledWith({
      where: {
        OR: [{ userId: { in: ['user_1'] } }, { otpCodeId: { in: ['otp_1'] } }],
        status: { in: ['sent', 'unconfirmed', 'dead_letter'] },
        updatedAt: { lt: cutoff },
      },
    });
    expect(tx.authEvent.deleteMany).toHaveBeenNthCalledWith(1, {
      where: {
        OR: [
          { userId: { in: ['user_1'] } },
          { phone: { in: ['+2348010000001'] } },
        ],
        createdAt: { lt: cutoff },
      },
    });
    expect(tx.authEvent.deleteMany).toHaveBeenNthCalledWith(2, {
      where: { userId: null, createdAt: { lt: cutoff } },
    });
    expect(tx.user.deleteMany).toHaveBeenCalledWith({
      where: expect.objectContaining({
        id: { in: ['user_1'] },
        otpCodes: { none: {} },
        authEvents: { none: {} },
        notificationJobs: { none: {} },
        refreshTokens: { none: {} },
      }) as unknown,
    });
    const order = [
      tx.notificationJob.deleteMany,
      tx.otpCode.deleteMany,
      tx.user.deleteMany,
    ].map((mock) => mock.mock.invocationCallOrder[0]);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('keeps a sign-up whose phone has recent unlinked auth activity', async () => {
    tx.user.findMany.mockResolvedValue([
      { id: 'user_1', phone: '+2348010000001' },
    ]);
    tx.authEvent.findMany.mockResolvedValue([{ phone: '+2348010000001' }]);
    tx.authEvent.deleteMany.mockReset().mockResolvedValue({ count: 0 });

    await expect(build(7).purgeExpired(now)).resolves.toEqual({
      skipped: false,
      abandonedSignups: 0,
      otpCodes: 0,
      authEvents: 0,
      notificationJobs: 0,
    });
    expect(tx.user.deleteMany).not.toHaveBeenCalled();
    expect(tx.authEvent.deleteMany).toHaveBeenCalledTimes(1);
    expect(tx.authEvent.deleteMany).toHaveBeenCalledWith({
      where: {
        userId: null,
        createdAt: { lt: new Date('2026-11-27T12:00:00.000Z') },
      },
    });
  });
});
