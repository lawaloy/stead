import {
  DEFAULT_SMS_PROVIDER_TIMEOUT_MS,
  smsProviderTimeoutMs,
} from './provider-request';

describe('smsProviderTimeoutMs underscore-grouped env values', () => {
  it.each(['1_000', '10_000'])(
    'falls back to 10 s for SMS_PROVIDER_TIMEOUT_MS=%p so parseInt cannot abort live SMS after 1 ms',
    (value) => {
      // Distinct from scientific 1e3 / 2e3 (Number honors 1000 / 2000) and
      // from the NaN token. Number('1_000') is NaN and fails isInteger.
      // parseInt('1_000') is 1 and parseInt('10_000') is 10, which would
      // abort live SMS after a few milliseconds and retry OTPs.
      expect(smsProviderTimeoutMs({ SMS_PROVIDER_TIMEOUT_MS: value })).toBe(
        DEFAULT_SMS_PROVIDER_TIMEOUT_MS,
      );
    },
  );
});
