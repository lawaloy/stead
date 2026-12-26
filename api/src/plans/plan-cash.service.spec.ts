import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PlanCashService } from './plan-cash.service';

const today = new Date('2027-02-16T12:00:00.000Z');
const occurrenceOn = new Date('2027-02-16T00:00:00.000Z');
const entry = {
  id: 'loan',
  userId: 'user_1',
  planId: 'plan_1',
  kind: 'repayment' as const,
  name: 'Loan',
  amountKobo: 5_000_000n,
  startsOn: occurrenceOn,
  dueOn: occurrenceOn,
  cadence: 'one_off' as const,
  endsOn: null,
  goalId: null,
  createdAt: today,
  updatedAt: today,
};
const transaction = {
  id: 'txn_1',
  amountKobo: 5_000_000n,
  direction: 'out',
  occurredAt: today,
  transferRef: null,
};
const matchRow = {
  id: 'match_1',
  userId: 'user_1',
  transactionId: 'txn_1',
  planEntryId: 'loan',
  occurrenceOn,
  source: 'manual',
};

describe('PlanCashService', () => {
  const prisma = {
    planEntry: { findMany: jest.fn(), findFirst: jest.fn() },
    planPaymentMatch: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      delete: jest.fn(),
    },
    planMatchSkip: {
      findMany: jest.fn(),
      deleteMany: jest.fn(),
      upsert: jest.fn(),
    },
    transaction: { findMany: jest.fn(), findFirst: jest.fn() },
  };
  let service: PlanCashService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new PlanCashService(prisma as unknown as PrismaService);
    prisma.planEntry.findMany.mockResolvedValue([entry]);
    prisma.planPaymentMatch.findMany.mockResolvedValue([]);
    prisma.planPaymentMatch.findFirst.mockResolvedValue(null);
    prisma.planPaymentMatch.create.mockResolvedValue({
      ...matchRow,
      source: 'auto',
    });
    prisma.planMatchSkip.findMany.mockResolvedValue([]);
    prisma.planMatchSkip.deleteMany.mockResolvedValue({ count: 0 });
    prisma.planMatchSkip.upsert.mockResolvedValue({});
    prisma.transaction.findMany.mockResolvedValue([transaction]);
    prisma.transaction.findFirst.mockResolvedValue(transaction);
    prisma.planEntry.findFirst.mockResolvedValue(entry);
  });

  it('auto-matches a unique payment, swallows collisions, and snapshots suggestions', async () => {
    const suggestions = await service.reconcile('user_1', today);
    expect(suggestions).toEqual([]);
    expect(prisma.planPaymentMatch.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 'user_1',
          transactionId: 'txn_1',
          planEntryId: 'loan',
          source: 'auto',
        }) as unknown,
      }),
    );

    prisma.planPaymentMatch.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('taken', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    await expect(service.reconcile('user_1', today)).resolves.toEqual([]);

    prisma.planPaymentMatch.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('fk', {
        code: 'P2003',
        clientVersion: 'test',
      }),
    );
    await expect(service.reconcile('user_1', today)).rejects.toThrow('fk');
    prisma.planPaymentMatch.create.mockRejectedValueOnce(new Error('offline'));
    await expect(service.reconcile('user_1', today)).rejects.toThrow('offline');

    prisma.planPaymentMatch.findMany.mockResolvedValue([matchRow]);
    const snapshot = await service.snapshot('user_1', today, '2027-08-20');
    expect(snapshot.matches).toEqual([
      {
        id: 'match_1',
        transactionId: 'txn_1',
        planEntryId: 'loan',
        occurrenceOn: '2027-02-16',
        source: 'manual',
      },
    ]);
    expect(snapshot.reservedCommitmentKobo).toBe(0);
  });

  it('confirms, skips, and unmatches payments with validation', async () => {
    prisma.planPaymentMatch.create.mockResolvedValue(matchRow);
    await expect(
      service.confirmMatch('user_1', {
        transactionId: 'txn_1',
        planEntryId: 'loan',
        occurrenceOn: 'not-a-date',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    prisma.transaction.findFirst.mockResolvedValueOnce(null);
    await expect(
      service.confirmMatch('user_1', {
        transactionId: 'missing',
        planEntryId: 'loan',
        occurrenceOn: '2027-02-16',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    prisma.planEntry.findFirst.mockResolvedValueOnce(null);
    await expect(
      service.confirmMatch('user_1', {
        transactionId: 'txn_1',
        planEntryId: 'missing',
        occurrenceOn: '2027-02-16',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    prisma.planPaymentMatch.findFirst.mockResolvedValueOnce(matchRow);
    await expect(
      service.confirmMatch('user_1', {
        transactionId: 'txn_1',
        planEntryId: 'loan',
        occurrenceOn: '2027-02-16',
      }),
    ).rejects.toThrow('already matched');
    await expect(
      service.confirmMatch('user_1', {
        transactionId: 'txn_1',
        planEntryId: 'loan',
        occurrenceOn: '2027-02-16',
      }),
    ).resolves.toMatchObject({ id: 'match_1', source: 'manual' });

    await expect(
      service.skipMatch('user_1', {
        transactionId: 'txn_1',
        planEntryId: 'loan',
        occurrenceOn: 'bad',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.skipMatch('user_1', {
        transactionId: 'txn_1',
        planEntryId: 'loan',
        occurrenceOn: '2027-02-16',
      }),
    ).resolves.toEqual({ ok: true });
    prisma.planPaymentMatch.findFirst.mockResolvedValueOnce(matchRow);
    await expect(
      service.skipMatch('user_1', {
        transactionId: 'txn_1',
        planEntryId: 'loan',
        occurrenceOn: '2027-02-16',
      }),
    ).resolves.toEqual({ ok: true });
    expect(prisma.planPaymentMatch.delete).toHaveBeenCalledWith({
      where: { id: 'match_1' },
    });

    prisma.planPaymentMatch.findFirst.mockResolvedValueOnce(null);
    await expect(service.unmatch('user_1', 'missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    prisma.planPaymentMatch.findFirst.mockResolvedValueOnce(matchRow);
    await expect(service.unmatch('user_1', 'match_1')).resolves.toEqual({
      ok: true,
      id: 'match_1',
    });
  });

  it('rejects unsupported match sources and plan entry shapes', async () => {
    expect(
      service.serializeMatch({ ...matchRow, source: 'auto' }),
    ).toMatchObject({ source: 'auto' });
    expect(() =>
      service.serializeMatch({ ...matchRow, source: 'guess' }),
    ).toThrow(BadRequestException);
    prisma.planEntry.findMany.mockResolvedValueOnce([
      { ...entry, kind: 'other' as never },
    ]);
    await expect(service.snapshot('user_1', today, null)).rejects.toThrow(
      'Unsupported plan entry.',
    );
    prisma.planEntry.findMany.mockResolvedValueOnce([
      { ...entry, cadence: 'yearly' as never },
    ]);
    await expect(service.snapshot('user_1', today, null)).rejects.toThrow(
      'Unsupported plan entry.',
    );
    prisma.planEntry.findMany.mockResolvedValueOnce([
      { ...entry, endsOn: new Date('2027-12-01T00:00:00.000Z') },
    ]);
    const ended = await service.snapshot('user_1', today, null);
    expect(ended.horizonEnd).toEqual('2027-05-17');
  });
});
