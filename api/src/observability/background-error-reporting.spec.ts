import { Logger } from '@nestjs/common';
import { AlertsScheduler } from '../alerts/alerts.scheduler';
import { NotificationConsumerService } from '../notifications/notification-consumer.service';
import { DataRetentionScheduler } from '../retention/data-retention.scheduler';

const tick = (target: object) =>
  (target as unknown as { tick: () => Promise<void> }).tick();

describe('background failure reporting', () => {
  let capture: jest.Mock;
  let errors: { capture: jest.Mock };

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    capture = jest.fn().mockResolvedValue(undefined);
    errors = { capture };
  });

  afterEach(() => jest.restoreAllMocks());

  it('reports a failed readiness alert evaluation', async () => {
    const error = new Error('db down');
    const scheduler = new AlertsScheduler(
      {
        alertPreference: { findMany: jest.fn().mockRejectedValue(error) },
      } as never,
      { evaluateUser: jest.fn() } as never,
      { recordSchedulerRun: jest.fn() } as never,
      errors as never,
    );

    await tick(scheduler);

    expect(capture).toHaveBeenCalledWith(error, {
      operation: 'alerts.scheduler.evaluate',
      background: true,
    });
  });

  it('reports a failed retention purge', async () => {
    const error = new TypeError('purge failed');
    const scheduler = new DataRetentionScheduler(
      {
        purgeExpired: jest.fn().mockRejectedValue(error),
        retentionDays: 30,
      } as never,
      { recordRetentionRun: jest.fn() } as never,
      errors as never,
    );

    await tick(scheduler);

    expect(capture).toHaveBeenCalledWith(error, {
      operation: 'data.retention.purge',
      background: true,
    });
  });

  describe('notification consumer', () => {
    const job = (attempts: number) => ({
      id: 'job_1',
      type: 'otp.requested',
      payload: { phone: '+2348010000001', otp: '123456' },
      attempts,
      maxAttempts: 3,
      correlationId: 'corr_1',
    });

    const consumer = (claimReadyJob: jest.Mock) =>
      new NotificationConsumerService(
        {
          claimReadyJob,
          canDeliver: jest.fn().mockResolvedValue(true),
          markFailed: jest.fn().mockResolvedValue(undefined),
        } as never,
        {
          sendOtp: jest.fn().mockRejectedValue(new Error('provider 500')),
        } as never,
        {
          recordNotificationPoll: jest.fn(),
          recordNotificationJob: jest.fn(),
        } as never,
        errors as never,
      );

    it('reports a failed poll', async () => {
      const error = new Error('claim failed');
      await tick(consumer(jest.fn().mockRejectedValue(error)));
      expect(capture).toHaveBeenCalledWith(error, {
        operation: 'notifications.poll',
        background: true,
      });
    });

    it('does not report a delivery failure that will be retried', async () => {
      await tick(consumer(jest.fn().mockResolvedValue(job(0))));
      expect(capture).not.toHaveBeenCalled();
    });

    it('reports a dead-lettered job with only its type', async () => {
      await tick(consumer(jest.fn().mockResolvedValue(job(2))));
      expect(capture).toHaveBeenCalledTimes(1);
      expect(capture).toHaveBeenCalledWith(expect.any(Error), {
        operation: 'notifications.job',
        background: true,
        jobType: 'otp.requested',
        terminal: true,
      });
      const [, context] = capture.mock.calls[0] as [unknown, object];
      expect(JSON.stringify(context)).not.toMatch(/job_1|corr_1|\+234|123456/);
    });
  });
});
