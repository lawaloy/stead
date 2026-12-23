import { Logger } from '@nestjs/common';
import {
  DATA_RETENTION_FIRST_RUN_DELAY_MS,
  DATA_RETENTION_INTERVAL_MS,
  DataRetentionScheduler,
} from './data-retention.scheduler';
import {
  DATA_RETENTION_BATCH_SIZE,
  DataRetentionService,
} from './data-retention.service';

describe('DataRetentionScheduler', () => {
  const result = (abandonedSignups: number) => ({
    skipped: false,
    abandonedSignups,
    otpCodes: abandonedSignups,
    authEvents: 0,
    notificationJobs: 0,
  });
  let retention: { purgeExpired: jest.Mock; retentionDays: number };
  let deletionLedger: { expireBefore: jest.Mock };
  let scheduler: DataRetentionScheduler;
  let logSpy: jest.SpyInstance;
  let errorSpy: jest.SpyInstance;

  const tick = () =>
    (scheduler as unknown as { tick: () => Promise<void> }).tick();

  beforeEach(() => {
    logSpy = jest
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);
    errorSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    retention = { purgeExpired: jest.fn(), retentionDays: 30 };
    deletionLedger = { expireBefore: jest.fn().mockResolvedValue(0) };
    scheduler = new DataRetentionScheduler(
      retention as unknown as DataRetentionService,
      { recordRetentionRun: jest.fn() } as never,
      { capture: jest.fn() } as never,
      deletionLedger as never,
    );
  });

  afterEach(() => {
    scheduler.onModuleDestroy();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('waits before the first run, then purges hourly', async () => {
    jest.useFakeTimers();
    retention.purgeExpired.mockResolvedValue(result(0));

    scheduler.onModuleInit();
    await jest.advanceTimersByTimeAsync(DATA_RETENTION_FIRST_RUN_DELAY_MS - 1);
    expect(retention.purgeExpired).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);
    expect(retention.purgeExpired).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(DATA_RETENTION_INTERVAL_MS);
    expect(retention.purgeExpired).toHaveBeenCalledTimes(2);
  });

  it('drains full batches and logs counts without customer identifiers', async () => {
    retention.purgeExpired
      .mockResolvedValueOnce(result(DATA_RETENTION_BATCH_SIZE))
      .mockResolvedValueOnce(result(2));

    await tick();

    expect(retention.purgeExpired).toHaveBeenCalledTimes(2);
    expect(logSpy).toHaveBeenCalledWith('Data retention purge completed', {
      retentionDays: 30,
      ...result(2),
    });
    expect(JSON.stringify(logSpy.mock.calls)).not.toMatch(/\+\d{6,}|user_/);
  });

  it('expires deletion ledger entries older than the retention window', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-07T12:00:00.000Z') });
    retention.purgeExpired.mockResolvedValue(result(0));
    deletionLedger.expireBefore.mockResolvedValue(3);

    await tick();

    expect(deletionLedger.expireBefore).toHaveBeenCalledWith(
      new Date('2026-11-07T12:00:00.000Z'),
    );
    expect(logSpy).toHaveBeenLastCalledWith(
      'Deletion ledger expiry completed',
      {
        retentionDays: 30,
        deletionLedgerExpired: 3,
      },
    );
  });

  it('reports a failed ledger expiry like a failed purge', async () => {
    retention.purgeExpired.mockResolvedValue(result(0));
    deletionLedger.expireBefore.mockRejectedValue(new Error('EACCES /var'));

    await tick();

    expect(errorSpy).toHaveBeenCalledWith('Data retention purge failed', {
      errorName: 'Error',
    });
  });

  it('skips a tick while a purge is still running', async () => {
    let release!: () => void;
    retention.purgeExpired.mockReturnValue(
      new Promise((resolve) => {
        release = () => resolve(result(0));
      }),
    );

    const first = tick();
    await tick();
    release();
    await first;

    expect(retention.purgeExpired).toHaveBeenCalledTimes(1);
  });

  it('logs only the error name when a purge fails', async () => {
    retention.purgeExpired.mockRejectedValue(
      new TypeError('row +2348010000001 failed'),
    );

    await tick();

    expect(errorSpy).toHaveBeenCalledWith('Data retention purge failed', {
      errorName: 'TypeError',
    });
  });
});
