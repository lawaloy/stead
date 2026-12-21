import { Prisma } from '@prisma/client';
import { BalancesController } from './balances.controller';

describe('balance corrections', () => {
  const req = { user: { userId: 'owner' } } as Parameters<
    BalancesController['get']
  >[0];
  const cashAccount = {
    findMany: jest.fn(),
    create: jest.fn(),
    updateMany: jest.fn(),
  };
  const transaction = { findMany: jest.fn(), updateMany: jest.fn() };
  const db = { cashAccount, transaction };
  const controller = new BalancesController({
    $transaction: (read: (client: typeof db) => unknown) => read(db),
    ...db,
  } as never);
  const day = '2025-02-28';
  const input = {
    name: '  Bank  ',
    currency: 'NGN' as const,
    openingOn: day,
    checkedOn: day,
    coverage: 'complete' as const,
    openingKobo: 0,
    closingKobo: 100,
  };
  beforeEach(() => {
    jest.resetAllMocks();
    cashAccount.findMany.mockResolvedValue([]);
    transaction.findMany.mockResolvedValue([]);
  });
  it('creates and corrects only owned accounts', async () => {
    await expect(controller.save(req, input)).resolves.toEqual({ ok: true });
    expect(cashAccount.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        name: 'Bank',
        userId: 'owner',
        openingKobo: 0n,
        closingKobo: 100n,
      }) as unknown,
    });
    cashAccount.updateMany
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 1 });
    const correction = { ...input, id: 'a' };
    await expect(controller.save(req, correction)).rejects.toThrow('not found');
    await expect(controller.save(req, correction)).resolves.toEqual({
      ok: true,
    });
    expect(cashAccount.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'owner', id: 'a' } }),
    );
  });
  it('reports conflicts separately from storage errors', async () => {
    cashAccount.create
      .mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('taken', {
          code: 'P2002',
          clientVersion: 'test',
        }),
      )
      .mockRejectedValueOnce(new Error('offline'));
    await expect(controller.save(req, input)).rejects.toThrow(
      'different account',
    );
    await expect(controller.save(req, input)).rejects.toThrow('offline');
  });
  it.each([
    { openingOn: '2025-02-29' },
    { openingOn: '0000-01-01' },
    { openingOn: '2025-03-01' },
    { checkedOn: '9999-12-31' },
  ])('rejects unusable date %p', async (change) => {
    await expect(
      controller.save(req, { ...input, ...change }),
    ).rejects.toThrow();
    expect(cashAccount.create).not.toHaveBeenCalled();
  });
  it('requires the complete current group of owned payment ids', async () => {
    const row = {
      amountKobo: 100n,
      direction: 'out',
      occurredAt: new Date(day),
      createdAt: new Date(day),
      userId: 'owner',
      goalId: null,
    };
    transaction.findMany.mockResolvedValue([
      { ...row, id: 'one' },
      { ...row, id: 'two' },
    ]);
    const sheet = await controller.get(req);
    expect(sheet.possibleDuplicates).toHaveLength(1);
    await expect(
      controller.keep(req, { ids: ['one', 'other'] }),
    ).rejects.toThrow('Refresh');
    expect(transaction.updateMany).not.toHaveBeenCalled();
    await expect(
      controller.keep(req, { ids: ['one', 'two'] }),
    ).resolves.toEqual({ ok: true });
    expect(transaction.updateMany).toHaveBeenCalledWith({
      where: { userId: 'owner', id: { in: ['one', 'two'] } },
      data: { distinctPayment: true },
    });
  });
});
