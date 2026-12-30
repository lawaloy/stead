import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PlanCashService } from './plan-cash.service';

const today = new Date('2027-02-16T12:00:00.000Z');
const occurrenceOn = new Date('2027-02-16T00:00:00.000Z');
const loan = {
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
const payment = {
  id: 'txn_1',
  amountKobo: 5_000_000n,
  direction: 'out',
  occurredAt: today,
  transferRef: null,
};

describe('PlanCashService', () => {
  const prisma = {
    planEntry: { findMany: jest.fn(), findFirst: jest.fn() },
    planPaymentMatch: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      createMany: jest.fn(),
      deleteMany: jest.fn(),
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

  afterEach(() => {
    jest.useRealTimers();
  });
  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers({ now: today });
    prisma.transaction.findFirst.mockResolvedValue(payment);
    prisma.planEntry.findFirst.mockResolvedValue(loan);
    service = new PlanCashService(prisma as unknown as PrismaService);
    prisma.planEntry.findMany.mockResolvedValue([loan]);
    prisma.planPaymentMatch.findMany.mockResolvedValue([]);
    prisma.planMatchSkip.findMany.mockResolvedValue([]);
    prisma.transaction.findMany.mockResolvedValue([payment]);
  });

  it('drops a future-dated match so the unpaid commitment stays reserved', async () => {
    prisma.transaction.findMany.mockResolvedValue([
      {
        ...payment,
        occurredAt: new Date('2027-02-20T12:00:00.000Z'),
      },
    ]);
    prisma.planPaymentMatch.findMany
      .mockResolvedValueOnce([
        {
          id: 'match_1',
          transactionId: 'txn_1',
          planEntryId: 'loan',
          occurrenceOn,
          source: 'auto',
        },
      ])
      .mockResolvedValueOnce([]);
    const snapshot = await service.snapshot('user_1', today, '2027-02-16');
    expect(prisma.planPaymentMatch.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user_1', id: { in: ['match_1'] } },
    });
    expect(prisma.planPaymentMatch.createMany).not.toHaveBeenCalled();
    expect(snapshot.reservedCommitmentKobo).toBe(5_000_000);
    expect(snapshot.matches).toEqual([]);
  });

  it('keeps a past biweekly match so the next cycle stays reserved', async () => {
    const previousOn = new Date('2027-02-01T00:00:00.000Z');
    const nextOn = new Date('2027-02-15T00:00:00.000Z');
    const nextDue = new Date('2027-02-15T12:00:00.000Z');
    prisma.planEntry.findMany.mockResolvedValue([
      {
        ...loan,
        cadence: 'biweekly' as const,
        startsOn: previousOn,
        dueOn: previousOn,
        endsOn: nextOn,
      },
    ]);
    prisma.transaction.findMany.mockResolvedValue([
      {
        ...payment,
        occurredAt: new Date('2027-02-08T12:00:00.000Z'),
      },
    ]);
    prisma.planPaymentMatch.findMany
      .mockResolvedValueOnce([
        {
          id: 'match_1',
          transactionId: 'txn_1',
          planEntryId: 'loan',
          occurrenceOn: previousOn,
          source: 'auto',
        },
      ])
      .mockResolvedValueOnce([
        {
          id: 'match_1',
          transactionId: 'txn_1',
          planEntryId: 'loan',
          occurrenceOn: previousOn,
          source: 'auto',
        },
      ]);

    const snapshot = await service.snapshot('user_1', nextDue, '2027-02-16');
    expect(prisma.planPaymentMatch.deleteMany).not.toHaveBeenCalled();
    expect(prisma.planPaymentMatch.createMany).not.toHaveBeenCalled();
    expect(snapshot.reservedCommitmentKobo).toBe(5_000_000);
    expect(snapshot.matches).toEqual([
      expect.objectContaining({
        id: 'match_1',
        occurrenceOn: '2027-02-01',
      }),
    ]);
  });

  it('drops a match after the recorded amount no longer equals the plan', async () => {
    prisma.transaction.findMany.mockResolvedValue([
      { ...payment, amountKobo: 1_000_000n },
    ]);
    prisma.planPaymentMatch.findMany
      .mockResolvedValueOnce([
        {
          id: 'match_1',
          transactionId: 'txn_1',
          planEntryId: 'loan',
          occurrenceOn,
          source: 'manual',
        },
      ])
      .mockResolvedValueOnce([]);
    const snapshot = await service.snapshot('user_1', today, '2027-02-16');
    expect(prisma.planPaymentMatch.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user_1', id: { in: ['match_1'] } },
    });
    expect(snapshot.reservedCommitmentKobo).toBe(5_000_000);
  });

  it('auto-matches a unique recorded payment and reserves unmatched costs', async () => {
    prisma.planPaymentMatch.create.mockResolvedValue({});
    prisma.planPaymentMatch.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          id: 'match_1',
          transactionId: 'txn_1',
          planEntryId: 'loan',
          occurrenceOn,
          source: 'auto',
        },
      ]);

    const snapshot = await service.snapshot('user_1', today, '2027-02-16');
    expect(prisma.planPaymentMatch.createMany).toHaveBeenCalledWith({
      data: [
        {
          userId: 'user_1',
          transactionId: 'txn_1',
          planEntryId: 'loan',
          occurrenceOn,
          source: 'auto',
        },
      ],
      skipDuplicates: true,
    });
    expect(snapshot.matches).toEqual([
      expect.objectContaining({ id: 'match_1', source: 'auto' }),
    ]);
    expect(snapshot.reservedCommitmentKobo).toBe(0);
  });

  it('keeps the bill reserved when a competing match wins, and surfaces failed writes', async () => {
    prisma.planPaymentMatch.createMany
      .mockResolvedValueOnce({ count: 0 })
      .mockRejectedValueOnce(new Error('write'));
    expect(
      (await service.snapshot('user_1', today, null)).reservedCommitmentKobo,
    ).toBe(5_000_000);
    await expect(service.snapshot('user_1', today, null)).rejects.toThrow(
      'write',
    );
  });
  it('keeps a settled payday matched after it leaves the forecast', async () => {
    const match = {
      id: 'settled',
      transactionId: payment.id,
      planEntryId: loan.id,
      occurrenceOn,
      source: 'manual',
    };
    prisma.planPaymentMatch.findMany.mockResolvedValue([match]);
    prisma.planEntry.findMany.mockResolvedValue([{ ...loan, kind: 'income' }]);
    prisma.transaction.findMany.mockResolvedValue([
      { ...payment, direction: 'in' },
    ]);
    const snapshot = await service.snapshot(
      'user_1',
      new Date('2027-02-17T12:00:00Z'),
      null,
    );
    expect(snapshot.unmatchedOccurrences).toEqual([]);
    expect(snapshot.matches).toHaveLength(1);
    expect(prisma.planPaymentMatch.deleteMany).not.toHaveBeenCalled();
  });
  it('refuses a future payment and an invented occurrence even on manual confirmation', async () => {
    const pair = {
      transactionId: payment.id,
      planEntryId: loan.id,
      occurrenceOn: '2027-02-16',
    };
    prisma.transaction.findFirst.mockResolvedValueOnce({
      ...payment,
      occurredAt: new Date('2027-02-17'),
    });
    await expect(service.confirmMatch('user_1', pair)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      service.confirmMatch('user_1', { ...pair, occurrenceOn: '2027-02-17' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.planPaymentMatch.create).not.toHaveBeenCalled();
  });

  it('confirms a manual match and rejects invalid or already matched pairs', async () => {
    prisma.transaction.findFirst.mockResolvedValue(payment);
    prisma.planEntry.findFirst.mockResolvedValue(loan);
    prisma.planPaymentMatch.findFirst.mockResolvedValue(null);
    prisma.planMatchSkip.deleteMany.mockResolvedValue({ count: 0 });
    prisma.planPaymentMatch.create.mockResolvedValue({
      id: 'match_1',
      transactionId: 'txn_1',
      planEntryId: 'loan',
      occurrenceOn,
      source: 'manual',
    });

    await expect(
      service.confirmMatch('user_1', {
        transactionId: 'txn_1',
        planEntryId: 'loan',
        occurrenceOn: '2027-02-16',
      }),
    ).resolves.toMatchObject({ id: 'match_1', source: 'manual' });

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

    prisma.planPaymentMatch.findFirst.mockResolvedValueOnce({ id: 'match_1' });
    await expect(
      service.confirmMatch('user_1', {
        transactionId: 'txn_1',
        planEntryId: 'loan',
        occurrenceOn: '2027-02-16',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('skips a suggestion, unmatches a payment, and rejects unknown matches', async () => {
    prisma.planPaymentMatch.findFirst.mockResolvedValueOnce({
      id: 'match_1',
      transactionId: 'txn_1',
      planEntryId: 'loan',
      occurrenceOn,
    });
    prisma.planPaymentMatch.delete.mockResolvedValue({});
    prisma.planMatchSkip.upsert.mockResolvedValue({});

    await expect(
      service.skipMatch('user_1', {
        transactionId: 'txn_1',
        planEntryId: 'loan',
        occurrenceOn: '2027-02-16',
      }),
    ).resolves.toEqual({ ok: true });

    await expect(
      service.skipMatch('user_1', {
        transactionId: 'txn_1',
        planEntryId: 'loan',
        occurrenceOn: 'bad',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    prisma.planPaymentMatch.findFirst.mockResolvedValueOnce({
      id: 'match_1',
      transactionId: 'txn_1',
      planEntryId: 'loan',
      occurrenceOn,
    });
    await expect(service.unmatch('user_1', 'match_1')).resolves.toEqual({
      ok: true,
      id: 'match_1',
    });

    prisma.planPaymentMatch.findFirst.mockResolvedValueOnce(null);
    await expect(service.unmatch('user_1', 'missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.planPaymentMatch.delete).toHaveBeenCalledWith({
      where: { id: 'match_1' },
    });
  });

  it('rejects unsupported stored match sources and plan entries', async () => {
    expect(
      service.serializeMatch({
        id: 'match_1',
        transactionId: 'txn_1',
        planEntryId: 'loan',
        occurrenceOn,
        source: 'auto',
      }),
    ).toMatchObject({ source: 'auto' });
    expect(() =>
      service.serializeMatch({
        id: 'match_1',
        transactionId: 'txn_1',
        planEntryId: 'loan',
        occurrenceOn,
        source: 'guess',
      }),
    ).toThrow(BadRequestException);

    prisma.planEntry.findMany.mockResolvedValue([
      { ...loan, kind: 'bill', cadence: 'weekly' },
    ]);
    await expect(
      service.snapshot('user_1', today, null),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects unsupported plan kinds and cadences separately and honors endsOn', async () => {
    prisma.planEntry.findMany.mockResolvedValueOnce([
      { ...loan, kind: 'other' as never },
    ]);
    await expect(service.snapshot('user_1', today, null)).rejects.toThrow(
      'Unsupported plan entry.',
    );
    prisma.planEntry.findMany.mockResolvedValueOnce([
      { ...loan, cadence: 'yearly' as never },
    ]);
    await expect(service.snapshot('user_1', today, null)).rejects.toThrow(
      'Unsupported plan entry.',
    );
    prisma.planPaymentMatch.create.mockResolvedValue({});
    prisma.planEntry.findMany.mockResolvedValueOnce([
      { ...loan, endsOn: new Date('2027-12-01T00:00:00.000Z') },
    ]);
    const ended = await service.snapshot('user_1', today, null);
    expect(ended.horizonEnd).toEqual('2027-05-17');
  });
});
