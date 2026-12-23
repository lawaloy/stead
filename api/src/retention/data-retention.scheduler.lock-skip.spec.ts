import { Logger } from '@nestjs/common';
import { DataRetentionScheduler } from './data-retention.scheduler';
import { DataRetentionService } from './data-retention.service';

describe('DataRetentionScheduler advisory-lock skip', () => {
  const skipped = {
    skipped: true,
    abandonedSignups: 0,
    otpCodes: 0,
    authEvents: 0,
    notificationJobs: 0,
  };
  let retention: { purgeExpired: jest.Mock; retentionDays: number };
  let deletionLedger: { expireBefore: jest.Mock };
  let recorded: Array<{ outcome: string; durationMs: number }>;
  let scheduler: DataRetentionScheduler;

  const tick = () =>
    (scheduler as unknown as { tick: () => Promise<void> }).tick();

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    retention = {
      purgeExpired: jest.fn().mockResolvedValue(skipped),
      retentionDays: 30,
    };
    deletionLedger = { expireBefore: jest.fn().mockResolvedValue(0) };
    recorded = [];
    scheduler = new DataRetentionScheduler(
      retention as unknown as DataRetentionService,
      {
        recordRetentionRun: (input: {
          outcome: string;
          durationMs: number;
        }) => {
          recorded.push(input);
        },
      } as never,
      { capture: jest.fn() } as never,
      deletionLedger as never,
    );
  });

  afterEach(() => {
    scheduler.onModuleDestroy();
    jest.restoreAllMocks();
  });

  it('records a lock-skipped purge as success so a waiting replica stays healthy', async () => {
    // Distinct from overlapping ticks, which record skipped and do not
    // refresh lastSuccessAt. Another instance holding the advisory lock is
    // cooperative idle: if this tick were skipped or an error, the replica
    // would look dead after the 3 h retention silence window.
    await tick();

    expect(retention.purgeExpired).toHaveBeenCalledTimes(1);
    expect(deletionLedger.expireBefore).toHaveBeenCalledTimes(1);
    expect(recorded).toHaveLength(1);
    expect(recorded[0]?.outcome).toBe('success');
    expect(recorded[0]?.durationMs).toBeGreaterThanOrEqual(0);
  });
});
