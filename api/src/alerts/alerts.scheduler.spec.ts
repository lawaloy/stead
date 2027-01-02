import { Logger } from '@nestjs/common';
import { AlertsScheduler } from './alerts.scheduler';
import { AlertsService } from './alerts.service';
import { PrismaService } from '../prisma/prisma.service';

describe('AlertsScheduler', () => {
  const now = new Date('2026-09-07T10:00:00.000Z');
  let prisma: { alertPreference: { findMany: jest.Mock } };
  let alerts: { evaluateUser: jest.Mock };
  let scheduler: AlertsScheduler;
  let metrics: { recordSchedulerRun: jest.Mock };
  let errorSpy: jest.SpyInstance;

  const tick = () =>
    (scheduler as unknown as { tick: () => Promise<void> }).tick();

  beforeEach(() => {
    jest.clearAllMocks();
    errorSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    prisma = { alertPreference: { findMany: jest.fn() } };
    alerts = { evaluateUser: jest.fn().mockResolvedValue(undefined) };
    metrics = { recordSchedulerRun: jest.fn() };
    scheduler = new AlertsScheduler(
      prisma as unknown as PrismaService,
      alerts as unknown as AlertsService,
      metrics as never,
      { capture: jest.fn() } as never,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('evaluates only customers with an enabled alert channel', async () => {
    prisma.alertPreference.findMany.mockResolvedValue([
      { userId: 'user_weekly' },
      { userId: 'user_risk' },
    ]);

    await scheduler.run(now);

    expect(prisma.alertPreference.findMany).toHaveBeenCalledWith({
      where: {
        OR: [{ weeklySummaryEnabled: true }, { riskAlertsEnabled: true }],
      },
      select: { userId: true },
    });
    expect(alerts.evaluateUser.mock.calls).toEqual([
      ['user_weekly', now],
      ['user_risk', now],
    ]);
  });

  it('skips a tick while a previous evaluation is still running', async () => {
    let release!: () => void;
    prisma.alertPreference.findMany.mockReturnValue(
      new Promise<{ userId: string }[]>((resolve) => {
        release = () => resolve([{ userId: 'user_1' }]);
      }),
    );

    const first = tick();
    const skipped = tick();
    await skipped;
    expect(alerts.evaluateUser).not.toHaveBeenCalled();

    release();
    await first;
    expect(alerts.evaluateUser).toHaveBeenCalledTimes(1);
    expect(alerts.evaluateUser).toHaveBeenCalledWith(
      'user_1',
      expect.any(Date),
    );
    expect(metrics.recordSchedulerRun).toHaveBeenCalledWith({
      outcome: 'skipped',
      durationMs: 0,
    });
  });

  it('still evaluates later users when one evaluateUser throws', async () => {
    prisma.alertPreference.findMany.mockResolvedValue([
      { userId: 'user_overflow' },
      { userId: 'user_ok' },
    ]);
    const overflow = new Error('Value out of range for the Int field');
    alerts.evaluateUser
      .mockRejectedValueOnce(overflow)
      .mockResolvedValueOnce(undefined);

    await expect(scheduler.run(now)).rejects.toBe(overflow);
    expect(alerts.evaluateUser.mock.calls).toEqual([
      ['user_overflow', now],
      ['user_ok', now],
    ]);
  });

  it('reports a second user failure while rethrowing the first', async () => {
    prisma.alertPreference.findMany.mockResolvedValue([
      { userId: 'user_a' },
      { userId: 'user_b' },
    ]);
    const first = new Error('dashboard unavailable');
    const second = new Error('invalid time zone');
    alerts.evaluateUser
      .mockRejectedValueOnce(first)
      .mockRejectedValueOnce(second);
    const capture = jest.fn();
    scheduler = new AlertsScheduler(
      prisma as unknown as PrismaService,
      alerts as unknown as AlertsService,
      metrics as never,
      { capture } as never,
    );

    await expect(scheduler.run(now)).rejects.toBe(first);
    expect(capture).toHaveBeenCalledWith(second, {
      operation: 'alerts.scheduler.evaluate',
      background: true,
    });
  });

  it('allows a later tick after an evaluation failure', async () => {
    prisma.alertPreference.findMany.mockResolvedValue([{ userId: 'user_1' }]);
    alerts.evaluateUser
      .mockRejectedValueOnce(new Error('dashboard unavailable'))
      .mockResolvedValueOnce(undefined);

    await tick();
    await tick();

    expect(alerts.evaluateUser).toHaveBeenCalledTimes(2);
    expect(errorSpy).toHaveBeenCalledWith('Readiness alert evaluation failed', {
      errorName: 'Error',
    });
    expect(metrics.recordSchedulerRun).toHaveBeenCalledWith({
      outcome: 'error',
      durationMs: expect.any(Number) as unknown,
    });
  });
});
