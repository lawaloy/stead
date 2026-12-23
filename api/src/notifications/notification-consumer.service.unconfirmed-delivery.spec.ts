import { Logger } from '@nestjs/common';
import {
  NotificationConsumerService,
  SmsDeliveryUnconfirmedError,
} from './notification-consumer.service';
import { NotificationJob } from './notification.types';

describe('NotificationConsumerService accepted-but-unconfirmed deliveries', () => {
  let service: NotificationConsumerService;
  let queue: {
    claimReadyJob: jest.Mock;
    markSucceeded: jest.Mock;
    markUnconfirmed: jest.Mock;
    markFailed: jest.Mock;
    redactTerminalPayloads: jest.Mock;
    canDeliver: jest.Mock;
  };
  let sms: { sendOtp: jest.Mock; sendMessage: jest.Mock };
  let metrics: {
    recordNotificationPoll: jest.Mock;
    recordNotificationJob: jest.Mock;
    recordUnconfirmedDelivery: jest.Mock;
  };
  let errors: { capture: jest.Mock };
  let logSpy: jest.SpiedFunction<Logger['log']>;
  let warnSpy: jest.SpiedFunction<Logger['warn']>;

  const job: NotificationJob = {
    id: 'job_1',
    correlationId: 'request_1',
    type: 'otp.requested',
    payload: { phone: '+2348012345678', otp: '481516' },
    status: 'processing',
    attempts: 0,
    maxAttempts: 3,
    nextRunAt: new Date('2026-12-07T12:00:00Z'),
    lockedAt: new Date('2026-12-07T12:00:00Z'),
    sentAt: null,
    failedAt: null,
    lastError: null,
    provider: null,
    providerMessageId: null,
    createdAt: new Date('2026-12-07T12:00:00Z'),
    updatedAt: new Date('2026-12-07T12:00:00Z'),
  };

  const tick = () => (service as unknown as { tick(): Promise<void> }).tick();

  beforeEach(() => {
    logSpy = jest
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);
    warnSpy = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    queue = {
      claimReadyJob: jest.fn().mockResolvedValue(job),
      markSucceeded: jest.fn(),
      markUnconfirmed: jest.fn(),
      markFailed: jest.fn(),
      redactTerminalPayloads: jest.fn().mockResolvedValue(undefined),
      canDeliver: jest.fn().mockReturnValue(true),
    };
    sms = { sendOtp: jest.fn(), sendMessage: jest.fn() };
    metrics = {
      recordNotificationPoll: jest.fn(),
      recordNotificationJob: jest.fn(),
      recordUnconfirmedDelivery: jest.fn(),
    };
    errors = { capture: jest.fn().mockResolvedValue(undefined) };
    service = new NotificationConsumerService(
      queue as never,
      sms as never,
      metrics as never,
      errors as never,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    ['twilio', { sid: 123 }],
    ['twilio', { sid: null, message_id: 99 }],
    ['twilio', '<html>Accepted</html>'],
    ['termii', {}],
    ['termii', { message_id: true }],
    ['termii', null],
  ] as const)(
    'records %s 2xx without a message id (%j) as unconfirmed, not sent or retried',
    async (provider, response) => {
      sms.sendOtp.mockResolvedValue({ ok: true, provider, response });

      await tick();

      expect(queue.markUnconfirmed).toHaveBeenCalledWith(job, { provider });
      expect(queue.markSucceeded).not.toHaveBeenCalled();
      expect(queue.markFailed).not.toHaveBeenCalled();
      expect(metrics.recordNotificationJob).toHaveBeenCalledWith({
        type: 'otp.requested',
        provider,
        outcome: 'unconfirmed',
        durationMs: expect.any(Number) as unknown,
      });
      expect(metrics.recordUnconfirmedDelivery).toHaveBeenCalledWith({
        provider,
        type: 'otp.requested',
      });
      expect(errors.capture).toHaveBeenCalledWith(
        expect.any(SmsDeliveryUnconfirmedError),
        {
          operation: 'notifications.job',
          background: true,
          jobType: 'otp.requested',
          provider,
          condition: 'sms_delivery_unconfirmed',
        },
      );
    },
  );

  it('applies to readiness messages too', async () => {
    queue.claimReadyJob.mockResolvedValue({
      ...job,
      type: 'risk.alert',
      payload: { phone: '+2348012345678', body: 'Your goal is at risk' },
    });
    sms.sendMessage.mockResolvedValue({
      ok: true,
      provider: 'termii',
      response: { code: 'ok' },
    });

    await tick();

    expect(queue.markUnconfirmed).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'risk.alert' }),
      { provider: 'termii' },
    );
    expect(metrics.recordUnconfirmedDelivery).toHaveBeenCalledWith({
      provider: 'termii',
      type: 'risk.alert',
    });
  });

  it('keeps the dev provider and unknown providers on the sent path', async () => {
    sms.sendOtp.mockResolvedValueOnce({
      ok: true,
      provider: 'dev',
      response: { accepted: true },
    });
    await tick();
    sms.sendOtp.mockResolvedValueOnce({
      ok: true,
      provider: undefined,
      response: {},
    });
    await tick();

    expect(queue.markSucceeded).toHaveBeenCalledTimes(2);
    expect(queue.markUnconfirmed).not.toHaveBeenCalled();
    expect(metrics.recordUnconfirmedDelivery).not.toHaveBeenCalled();
    expect(errors.capture).not.toHaveBeenCalled();
  });

  it('never logs or reports the phone number or the code', async () => {
    sms.sendOtp.mockResolvedValue({
      ok: true,
      provider: 'twilio',
      response: { to: '+2348012345678', body: 'Your Stead OTP is 481516' },
    });

    await tick();

    const reported = JSON.stringify([
      ...logSpy.mock.calls,
      ...warnSpy.mock.calls,
      ...errors.capture.mock.calls.map(([error, context]): unknown[] => [
        (error as Error).message,
        context as unknown,
      ]),
    ]);
    expect(warnSpy).toHaveBeenCalledWith(
      'Notification job accepted but unconfirmed',
      { jobId: 'job_1', type: 'otp.requested', provider: 'twilio', attempt: 1 },
    );
    expect(reported).not.toContain('2348012345678');
    expect(reported).not.toContain('481516');
  });
});
