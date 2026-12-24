import { NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { NotificationQueueService } from '../notifications/notification-queue.service';
import { PrismaService } from '../prisma/prisma.service';
import { AccountService } from './account.service';

const phone = '+2348012345678';

describe('AccountService deletion ledger', () => {
  const order: string[] = [];
  const prisma = {
    user: { findUnique: jest.fn(), deleteMany: jest.fn() },
    notificationJob: { deleteMany: jest.fn() },
    authEvent: { deleteMany: jest.fn() },
    otpCode: { deleteMany: jest.fn() },
    transaction: { deleteMany: jest.fn() },
    alertState: { deleteMany: jest.fn() },
    alertPreference: { deleteMany: jest.fn() },
    consentPreference: { deleteMany: jest.fn() },
    consentRecord: { deleteMany: jest.fn() },
    planPaymentMatch: { deleteMany: jest.fn() },
    planMatchSkip: { deleteMany: jest.fn() },
    planEntry: { deleteMany: jest.fn() },
    plan: { deleteMany: jest.fn() },
    goal: { deleteMany: jest.fn() },
    $transaction: jest.fn(),
  };
  const notifications = {
    beginAccountDeletion: jest.fn(),
    restoreForAccount: jest.fn(),
    finalizeAccountDeletion: jest.fn(),
  };
  const ledger = { append: jest.fn() };
  let service: AccountService;
  let errorSpy: jest.SpiedFunction<Logger['error']>;

  beforeEach(() => {
    jest.clearAllMocks();
    order.length = 0;
    errorSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    service = new AccountService(
      prisma as unknown as PrismaService,
      notifications as unknown as NotificationQueueService,
      ledger,
    );
    prisma.user.findUnique.mockResolvedValue({ phone });
    notifications.beginAccountDeletion.mockResolvedValue([]);
    prisma.user.deleteMany.mockImplementation(() => {
      order.push('user.deleteMany');
      return Promise.resolve({ count: 1 });
    });
    ledger.append.mockImplementation(() => {
      order.push('ledger.append');
      return Promise.resolve();
    });
    // Like Prisma: a callback rejection rolls the transaction back.
    prisma.$transaction.mockImplementation(
      async (callback: (transaction: typeof prisma) => Promise<unknown>) => {
        const result = await callback(prisma);
        order.push('commit');
        return result;
      },
    );
  });

  afterEach(() => jest.restoreAllMocks());

  it('records the account ID and the response time inside the transaction', async () => {
    const response = await service.deleteAccount('user_1', {
      confirmation: 'DELETE',
    });

    expect(ledger.append).toHaveBeenCalledTimes(1);
    expect(ledger.append).toHaveBeenCalledWith({
      accountId: 'user_1',
      deletedAt: new Date(response.deletedAt),
    });
    expect(order).toEqual(['user.deleteMany', 'ledger.append', 'commit']);
    expect(JSON.stringify(ledger.append.mock.calls)).not.toContain(phone);
  });

  it('fails the deletion and rolls back when the ledger write fails', async () => {
    ledger.append.mockRejectedValue(
      Object.assign(new Error(`ENOSPC writing ${phone}`), { name: 'Error' }),
    );

    await expect(
      service.deleteAccount('user_1', { confirmation: 'DELETE' }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);

    expect(order).not.toContain('commit');
    expect(notifications.restoreForAccount).toHaveBeenCalledWith('user_1');
    expect(notifications.finalizeAccountDeletion).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalledWith(
      'Deletion ledger write failed; deletion rolled back',
      { errorName: 'Error' },
    );
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain(phone);
  });

  it('replays a deletion through the same erase path without a new entry', async () => {
    await expect(service.replayDeletion('user_1')).resolves.toBe(true);

    expect(prisma.user.deleteMany).toHaveBeenCalledWith({
      where: { id: 'user_1' },
    });
    expect(prisma.otpCode.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user_1' },
    });
    expect(notifications.finalizeAccountDeletion).toHaveBeenCalledWith(
      'user_1',
    );
    expect(ledger.append).not.toHaveBeenCalled();
  });

  it('treats a replay of an account that is already gone as a no-op', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.replayDeletion('user_1')).resolves.toBe(false);

    prisma.user.findUnique.mockResolvedValue({ phone });
    prisma.user.deleteMany.mockResolvedValue({ count: 0 });
    await expect(service.replayDeletion('user_1')).resolves.toBe(false);
    expect(ledger.append).not.toHaveBeenCalled();
  });

  it('surfaces other replay failures', async () => {
    prisma.$transaction.mockRejectedValue(new Error('database unavailable'));
    await expect(service.replayDeletion('user_1')).rejects.toThrow(
      'database unavailable',
    );
    await expect(
      service.deleteAccount('user_1', { confirmation: 'DELETE' }),
    ).rejects.not.toBeInstanceOf(NotFoundException);
  });
});
