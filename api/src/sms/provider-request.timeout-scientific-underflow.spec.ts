import {
  DEFAULT_SMS_PROVIDER_TIMEOUT_MS,
  smsProviderTimeoutMs,
} from './provider-request';

describe('smsProviderTimeoutMs scientific-notation underflow', () => {
  it.each(['1e-1', '1e-2'])(
    'falls back to 10 s for SMS_PROVIDER_TIMEOUT_MS=%p so parseInt cannot arm a 1 ms deadline',
    (value) => {
      // Distinct from 0 / -1 / '' / 1.5 / Infinity: Number('1e-1') is 0.1
      // and fails isInteger. parseInt('1e-1') is 1, which would abort live
      // SMS after 1 ms and retry OTPs.
      expect(smsProviderTimeoutMs({ SMS_PROVIDER_TIMEOUT_MS: value })).toBe(
        DEFAULT_SMS_PROVIDER_TIMEOUT_MS,
      );
    },
  );
});
