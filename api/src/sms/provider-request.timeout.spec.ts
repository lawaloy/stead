import { EventEmitter } from 'events';
import * as https from 'https';
import { TermiiClient } from './termii.client';
import { TwilioClient } from './twilio.client';
import {
  DEFAULT_SMS_PROVIDER_TIMEOUT_MS,
  smsProviderTimeoutMs,
} from './provider-request';

jest.mock('https');

type MockRequest = EventEmitter & {
  write: jest.Mock;
  end: jest.Mock;
  destroy: jest.Mock;
};

describe('SMS provider request deadline', () => {
  const originalEnv = { ...process.env };
  let req: MockRequest;

  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['queueMicrotask', 'nextTick'] });
    jest.resetAllMocks();
    process.env.TWILIO_ACCOUNT_SID = 'ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx';
    process.env.TWILIO_AUTH_TOKEN = 'twilio-token';
    process.env.TERMII_API_KEY = 'termii-key';
    process.env.SMS_PROVIDER_TIMEOUT_MS = '2000';
    req = Object.assign(new EventEmitter(), {
      write: jest.fn(),
      end: jest.fn(),
      destroy: jest.fn(),
    });
    // The provider accepts the connection but never answers.
    (https.request as jest.Mock).mockReturnValue(req);
  });

  afterEach(() => {
    jest.useRealTimers();
    process.env = { ...originalEnv };
  });

  it.each([
    [
      'Twilio',
      () =>
        new TwilioClient().sendMessage({
          to: '+15551234567',
          body: 'OTP 123456',
          from: '+15557654321',
        }),
    ],
    [
      'Termii',
      () =>
        new TermiiClient().sendMessage({
          to: '+2348010000001',
          from: 'STEAD',
          sms: 'OTP 123456',
        }),
    ],
  ])(
    'rejects and aborts a stalled %s request at the deadline',
    async (provider, send) => {
      const pending = send();
      const outcome = expect(pending).rejects.toMatchObject({
        code: 'SMS_PROVIDER_TIMEOUT',
        message: `${provider} API timed out after 2000ms`,
      });

      await jest.advanceTimersByTimeAsync(1_999);
      expect(req.destroy).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(1);

      await outcome;
      expect(req.destroy).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'SMS_PROVIDER_TIMEOUT' }),
      );
    },
  );

  it('clears the deadline once the provider answers', async () => {
    (https.request as jest.Mock).mockImplementation(
      (_options: unknown, callback: (res: EventEmitter) => void) => {
        const res = Object.assign(new EventEmitter(), { statusCode: 201 });
        callback(res);
        queueMicrotask(() => {
          res.emit('data', '{"sid":"SM123"}');
          res.emit('end');
        });
        return req;
      },
    );

    await expect(
      new TwilioClient().sendMessage({
        to: '+15551234567',
        body: 'OTP 123456',
        from: '+15557654321',
      }),
    ).resolves.toEqual({ sid: 'SM123' });
    expect(jest.getTimerCount()).toBe(0);
    expect(req.destroy).not.toHaveBeenCalled();
  });

  it('falls back to the default deadline for a missing or invalid value', () => {
    expect(smsProviderTimeoutMs({})).toBe(DEFAULT_SMS_PROVIDER_TIMEOUT_MS);
    expect(smsProviderTimeoutMs({ SMS_PROVIDER_TIMEOUT_MS: 'abc' })).toBe(
      DEFAULT_SMS_PROVIDER_TIMEOUT_MS,
    );
    expect(smsProviderTimeoutMs({ SMS_PROVIDER_TIMEOUT_MS: '2500' })).toBe(
      2500,
    );
  });
});
