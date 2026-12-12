import {
  DEFAULT_SMS_PROVIDER_TIMEOUT_MS,
  smsProviderTimeoutMs,
} from './provider-request';

describe('smsProviderTimeoutMs scientific-notation zero', () => {
  it.each(['0e0', '0E0'])(
    'falls back to 10 s for SMS_PROVIDER_TIMEOUT_MS=%p so a denylist of 0 cannot arm a 0 ms deadline',
    (value) => {
      // Distinct from the '0' token, from 1e-1 underflow, and from duration
      // 0e0. Number('0e0') is 0 and fails configured > 0. A denylist of '0'
      // still reaches Number(); setTimeout(fn, 0) would abort live SMS
      // immediately and retry OTPs.
      expect(smsProviderTimeoutMs({ SMS_PROVIDER_TIMEOUT_MS: value })).toBe(
        DEFAULT_SMS_PROVIDER_TIMEOUT_MS,
      );
    },
  );
});
