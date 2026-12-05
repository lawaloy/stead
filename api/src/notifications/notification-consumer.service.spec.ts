import { Logger } from '@nestjs/common';
import { NotificationConsumerService } from './notification-consumer.service';
import { NotificationJob } from './notification.types';

describe('NotificationConsumerService', () => {
  let service: NotificationConsumerService;
  let queue: {
    claimReadyJob: jest.Mock;
    markSucceeded: jest.Mock;
    markFailed: jest.Mock;
    redactTerminalPayloads: jest.Mock;
    canDeliver: jest.Mock;
  };
  let sms: {
    sendOtp: jest.Mock;
    sendMessage: jest.Mock;
  };
  let metrics: {
    recordNotificationPoll: jest.Mock;
    recordNotificationJob: jest.Mock;
  };

  const job: NotificationJob = {
    id: 'job_1',
    type: 'otp.requested',
    payload: { phone: '+2348012345678', otp: '123456' },
    status: 'processing',
    attempts: 0,
    maxAttempts: 3,
    nextRunAt: new Date('2026-03-29T12:00:00Z'),
    lockedAt: new Date('2026-03-29T12:00:00Z'),
    sentAt: null,
    failedAt: null,
    lastError: null,
    provider: null,
    providerMessageId: null,
    correlationId: 'request_1',
    createdAt: new Date('2026-03-29T12:00:00Z'),
    updatedAt: new Date('2026-03-29T12:00:00Z'),
  };

  let errorSpy: jest.SpiedFunction<Logger['error']>;

  const tick = () => (service as unknown as { tick(): Promise<void> }).tick();

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    errorSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);

    queue = {
      claimReadyJob: jest.fn(),
      markSucceeded: jest.fn(),
      markFailed: jest.fn(),
      redactTerminalPayloads: jest.fn().mockResolvedValue(undefined),
      canDeliver: jest.fn().mockReturnValue(true),
    };
    sms = {
      sendOtp: jest.fn(),
      sendMessage: jest.fn(),
    };
    metrics = {
      recordNotificationPoll: jest.fn(),
      recordNotificationJob: jest.fn(),
    };
    service = new NotificationConsumerService(
      queue as never,
      sms as never,
      metrics as never,
      { capture: jest.fn() } as never,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('sends ready otp jobs and records provider message metadata', async () => {
    queue.claimReadyJob.mockResolvedValue(job);
    sms.sendOtp.mockResolvedValue({
      ok: true,
      provider: 'twilio',
      response: { sid: 'SM123' },
    });

    await tick();

    expect(sms.sendOtp).toHaveBeenCalledWith('+2348012345678', '123456');
    expect(queue.markSucceeded).toHaveBeenCalledWith(job, {
      provider: 'twilio',
      providerMessageId: 'SM123',
    });
    expect(queue.markFailed).not.toHaveBeenCalled();
    expect(metrics.recordNotificationJob).toHaveBeenCalledWith({
      durationMs: expect.any(Number) as unknown,
      outcome: 'sent',
      provider: 'twilio',
      type: 'otp.requested',
    });
    expect(metrics.recordNotificationPoll).toHaveBeenCalledWith({
      durationMs: expect.any(Number) as unknown,
      outcome: 'processed',
    });
  });

  it('does not deliver a claimed job once account deletion starts', async () => {
    queue.claimReadyJob.mockResolvedValue({ ...job, userId: 'user_1' });
    queue.canDeliver.mockReturnValue(false);

    await tick();

    expect(sms.sendOtp).not.toHaveBeenCalled();
    expect(queue.markSucceeded).not.toHaveBeenCalled();
    expect(queue.markFailed).not.toHaveBeenCalled();
    expect(metrics.recordNotificationJob).toHaveBeenCalledWith({
      durationMs: expect.any(Number) as unknown,
      outcome: 'cancelled',
      provider: 'none',
      type: 'otp.requested',
    });
  });

  it('delivers readiness jobs through the generic SMS path', async () => {
    const alertJob: NotificationJob = {
      ...job,
      type: 'risk.alert',
      payload: { phone: '+2348012345678', body: 'Review your savings pace.' },
    };
    queue.claimReadyJob.mockResolvedValue(alertJob);
    sms.sendMessage.mockResolvedValue({
      ok: true,
      provider: 'termii',
      response: { message_id: 'msg-1' },
    });

    await tick();

    expect(sms.sendMessage).toHaveBeenCalledWith(
      '+2348012345678',
      'Review your savings pace.',
    );
    expect(queue.markSucceeded).toHaveBeenCalledWith(alertJob, {
      provider: 'termii',
      providerMessageId: 'msg-1',
    });
  });

  it.each([
    ['risk.recovery', 'Rent has recovered to stable (score 72).'],
    ['weekly.summary', 'Stead weekly: Rent is 40% ready.'],
  ] as const)(
    'delivers %s jobs through the generic SMS path',
    async (type, body) => {
      const readinessJob: NotificationJob = {
        ...job,
        type,
        payload: { phone: '+2348012345678', body },
      };
      queue.claimReadyJob.mockResolvedValue(readinessJob);
      sms.sendMessage.mockResolvedValue({
        ok: true,
        provider: 'termii',
        response: { message_id: `msg-${type}` },
      });

      await tick();

      expect(sms.sendMessage).toHaveBeenCalledWith('+2348012345678', body);
      expect(queue.markSucceeded).toHaveBeenCalledWith(readinessJob, {
        provider: 'termii',
        providerMessageId: `msg-${type}`,
      });
      expect(sms.sendOtp).not.toHaveBeenCalled();
    },
  );

  it('marks jobs failed when the sms provider rejects', async () => {
    const error = new Error('provider down');
    queue.claimReadyJob.mockResolvedValue(job);
    sms.sendOtp.mockRejectedValue(error);

    await tick();

    expect(queue.markSucceeded).not.toHaveBeenCalled();
    expect(queue.markFailed).toHaveBeenCalledWith(job, error);
    expect(metrics.recordNotificationJob).toHaveBeenCalledWith({
      durationMs: expect.any(Number) as unknown,
      outcome: 'retry',
      provider: 'none',
      type: 'otp.requested',
    });
  });

  it('skips work when no ready job is claimed', async () => {
    queue.claimReadyJob.mockResolvedValue(null);

    await tick();

    expect(sms.sendOtp).not.toHaveBeenCalled();
    expect(queue.markSucceeded).not.toHaveBeenCalled();
    expect(queue.markFailed).not.toHaveBeenCalled();
    expect(metrics.recordNotificationPoll).toHaveBeenCalledWith({
      durationMs: expect.any(Number) as unknown,
      outcome: 'empty',
    });
  });

  it('marks unsupported job types as failed', async () => {
    queue.claimReadyJob.mockResolvedValue({
      ...job,
      type: 'unknown.event',
    });

    await tick();

    expect(sms.sendOtp).not.toHaveBeenCalled();
    expect(queue.markSucceeded).not.toHaveBeenCalled();
    expect(queue.markFailed).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'job_1' }),
      expect.objectContaining({
        message: 'Unsupported notification job type',
      }),
    );
  });

  it('records a null provider message id when the sms response has no id', async () => {
    queue.claimReadyJob.mockResolvedValue(job);
    sms.sendOtp.mockResolvedValue({
      ok: true,
      provider: 'dev',
      response: { accepted: true },
    });

    await tick();

    expect(queue.markSucceeded).toHaveBeenCalledWith(job, {
      provider: 'dev',
      providerMessageId: null,
    });
  });

  it.each([null, 'SM123', 42] as const)(
    'records a null provider message id for non-object sms responses (%p)',
    async (response) => {
      queue.claimReadyJob.mockResolvedValue(job);
      sms.sendOtp.mockResolvedValue({
        ok: true,
        provider: 'dev',
        response,
      });

      await tick();

      expect(queue.markSucceeded).toHaveBeenCalledWith(job, {
        provider: 'dev',
        providerMessageId: null,
      });
    },
  );

  it.each([{ sid: 123 }, { message_id: true }, { sid: null, message_id: 99 }])(
    'records a null provider message id when sid/message_id are non-strings (%p)',
    async (response) => {
      queue.claimReadyJob.mockResolvedValue(job);
      sms.sendOtp.mockResolvedValue({
        ok: true,
        provider: 'twilio',
        response,
      });

      await tick();

      expect(queue.markSucceeded).toHaveBeenCalledWith(job, {
        provider: 'twilio',
        providerMessageId: null,
      });
    },
  );

  it('never includes phone numbers or OTPs in delivery logs', async () => {
    const logSpy = jest.spyOn(Logger.prototype, 'log');
    const warnSpy = jest.spyOn(Logger.prototype, 'warn');

    queue.claimReadyJob.mockResolvedValue({
      ...job,
      payload: { phone: '1234', otp: '123456' },
    });
    sms.sendOtp.mockResolvedValue({
      ok: true,
      provider: 'dev',
      response: { accepted: true },
    });

    await tick();

    expect(logSpy).toHaveBeenCalledWith('Notification job sent', {
      attempt: 1,
      jobId: 'job_1',
      provider: 'dev',
      type: 'otp.requested',
    });

    queue.claimReadyJob.mockResolvedValue({
      ...job,
      payload: { phone: '+2348012345678', otp: '123456' },
    });
    sms.sendOtp.mockRejectedValue(new Error('provider down'));

    await tick();

    const logged = [...logSpy.mock.calls, ...warnSpy.mock.calls]
      .flat()
      .map(String)
      .join(' ');
    expect(logged).not.toContain('1234');
    expect(logged).not.toContain('+2348012345678');
    expect(logged).not.toContain('123456');
  });

  it('does not start a second claim while the first claim is still awaiting', async () => {
    let resolveClaim: (value: NotificationJob | null) => void;
    const claimPromise = new Promise<NotificationJob | null>((resolve) => {
      resolveClaim = resolve;
    });
    queue.claimReadyJob.mockReturnValue(claimPromise);

    const firstTick = tick();
    await tick();

    expect(queue.claimReadyJob).toHaveBeenCalledTimes(1);
    expect(metrics.recordNotificationPoll).toHaveBeenCalledWith({
      outcome: 'skipped',
      durationMs: 0,
    });

    resolveClaim!(null);
    await firstTick;

    expect(sms.sendOtp).not.toHaveBeenCalled();
    expect(queue.markSucceeded).not.toHaveBeenCalled();
    expect(queue.markFailed).not.toHaveBeenCalled();
  });

  it('does not claim another job while a send is in flight', async () => {
    let resolveSend: (value: {
      ok: boolean;
      provider: string;
      response: Record<string, string>;
    }) => void;
    const sendPromise = new Promise<{
      ok: boolean;
      provider: string;
      response: Record<string, string>;
    }>((resolve) => {
      resolveSend = resolve;
    });
    queue.claimReadyJob.mockResolvedValue(job);
    sms.sendOtp.mockReturnValue(sendPromise);

    const firstTick = tick();
    await Promise.resolve();
    await tick();

    expect(queue.claimReadyJob).toHaveBeenCalledTimes(1);

    resolveSend!({
      ok: true,
      provider: 'termii',
      response: { message_id: 'termii-123' },
    });
    await firstTick;

    expect(queue.markSucceeded).toHaveBeenCalledWith(job, {
      provider: 'termii',
      providerMessageId: 'termii-123',
    });
  });

  it('starts and clears the polling interval on module lifecycle hooks', async () => {
    jest.useFakeTimers();
    queue.claimReadyJob.mockResolvedValue(null);

    await service.onModuleInit();
    expect(queue.redactTerminalPayloads).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(300);

    expect(queue.claimReadyJob).toHaveBeenCalledTimes(1);

    service.onModuleDestroy();
    await jest.advanceTimersByTimeAsync(600);

    expect(queue.claimReadyJob).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });

  it('fails closed when a claimed OTP payload was already redacted', async () => {
    const redactedJob = {
      ...job,
      payload: { phone: '<redacted>', redacted: true } as const,
    };
    queue.claimReadyJob.mockResolvedValue(redactedJob);

    await tick();

    expect(sms.sendOtp).not.toHaveBeenCalled();
    expect(queue.markSucceeded).not.toHaveBeenCalled();
    expect(queue.markFailed).toHaveBeenCalledWith(
      redactedJob,
      expect.objectContaining({
        message: 'OTP notification payload has been redacted',
      }),
    );
  });

  it('records a dead_letter job metric when the last delivery attempt fails', async () => {
    const lastAttempt = { ...job, attempts: 2, maxAttempts: 3 };
    const error = new Error('provider down');
    queue.claimReadyJob.mockResolvedValue(lastAttempt);
    sms.sendOtp.mockRejectedValue(error);

    await tick();

    expect(queue.markFailed).toHaveBeenCalledWith(lastAttempt, error);
    expect(metrics.recordNotificationJob).toHaveBeenCalledWith({
      durationMs: expect.any(Number) as unknown,
      outcome: 'dead_letter',
      provider: 'none',
      type: 'otp.requested',
    });
    expect(metrics.recordNotificationPoll).toHaveBeenCalledWith({
      durationMs: expect.any(Number) as unknown,
      outcome: 'processed',
    });
  });

  it('swallows claim errors so the poll loop cannot crash the process', async () => {
    queue.claimReadyJob.mockRejectedValue(new Error('db unavailable'));

    await expect(tick()).resolves.toBeUndefined();

    expect(sms.sendOtp).not.toHaveBeenCalled();
    expect(queue.markSucceeded).not.toHaveBeenCalled();
    expect(queue.markFailed).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalledWith('Notification poll failed', {
      errorName: 'Error',
    });
    expect(metrics.recordNotificationPoll).toHaveBeenCalledWith({
      durationMs: expect.any(Number) as unknown,
      outcome: 'error',
    });
  });

  it('logs a fallback message when the poll fails with a non-Error rejection', async () => {
    queue.claimReadyJob.mockRejectedValue('db unavailable');

    await expect(tick()).resolves.toBeUndefined();

    expect(sms.sendOtp).not.toHaveBeenCalled();
    expect(queue.markSucceeded).not.toHaveBeenCalled();
    expect(queue.markFailed).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalledWith('Notification poll failed', {
      errorName: 'UnknownError',
    });
  });

  it('resets the in-flight flag after a claim failure so the next poll can run', async () => {
    queue.claimReadyJob
      .mockRejectedValueOnce(new Error('db unavailable'))
      .mockResolvedValueOnce(null);

    await tick();
    await tick();

    expect(queue.claimReadyJob).toHaveBeenCalledTimes(2);
  });

  it('swallows markFailed errors so a persistence failure cannot crash the poll', async () => {
    const providerError = new Error('provider down');
    queue.claimReadyJob.mockResolvedValueOnce(job).mockResolvedValueOnce(null);
    sms.sendOtp.mockRejectedValue(providerError);
    queue.markFailed.mockRejectedValueOnce(new Error('db write failed'));

    await expect(tick()).resolves.toBeUndefined();

    expect(queue.markFailed).toHaveBeenCalledWith(job, providerError);
    expect(errorSpy).toHaveBeenCalledWith('Notification poll failed', {
      errorName: 'Error',
    });

    await tick();

    expect(queue.claimReadyJob).toHaveBeenCalledTimes(2);
  });
});
