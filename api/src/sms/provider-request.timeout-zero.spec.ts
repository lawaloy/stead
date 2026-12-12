import {
  DEFAULT_SMS_PROVIDER_TIMEOUT_MS,
  smsProviderTimeoutMs,
} from './provider-request';

describe('smsProviderTimeoutMs non-positive env values', () => {
  it.each(['0', '-1', '', '1.5'])(
    'falls back to 10 s for SMS_PROVIDER_TIMEOUT_MS=%p so the serial worker cannot lose its deadline',
    (value) => {
      expect(smsProviderTimeoutMs({ SMS_PROVIDER_TIMEOUT_MS: value })).toBe(
        DEFAULT_SMS_PROVIDER_TIMEOUT_MS,
      );
    },
  );
});
