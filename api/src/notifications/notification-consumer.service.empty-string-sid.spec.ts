import { Logger } from '@nestjs/common';
import {
  NotificationConsumerService,
  SmsDeliveryUnconfirmedError,
} from './notification-consumer.service';
import { NotificationJob } from './notification.types';

describe('NotificationConsumerService empty-string provider ids', () => {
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
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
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
    ['twilio', { sid: '' }],
    ['termii', { message_id: '' }],
  ] as const)(
    'records %s 2xx with an empty-string message id as unconfirmed, not sent',
    async (provider, response) => {
      // Distinct from a missing, null, numeric, or boolean id. An empty
      // string is still a string, so extractProviderMessageId returns it;
      // treating that as sent would skip retries and hide a duplicate-OTP
      // risk. Changing `!providerMessageId` to `!= null` would mark these sent.
      sms.sendOtp.mockResolvedValue({ ok: true, provider, response });

      await tick();

      expect(queue.markUnconfirmed).toHaveBeenCalledWith(job, { provider });
      expect(queue.markSucceeded).not.toHaveBeenCalled();
      expect(queue.markFailed).not.toHaveBeenCalled();
      expect(metrics.recordUnconfirmedDelivery).toHaveBeenCalledWith({
        provider,
        type: 'otp.requested',
      });
      expect(errors.capture).toHaveBeenCalledWith(
        expect.any(SmsDeliveryUnconfirmedError),
        expect.objectContaining({
          condition: 'sms_delivery_unconfirmed',
          provider,
        }),
      );
    },
  );
});
