import { smsProviderTimeoutMs } from './provider-request';

describe('smsProviderTimeoutMs scientific-notation integers', () => {
  it.each([
    ['1e3', 1_000],
    ['2e3', 2_000],
  ])(
    'honors SMS_PROVIDER_TIMEOUT_MS=%p as %p ms so parseInt cannot abort live SMS after 1 ms',
    (value, expected) => {
      // Distinct from 1e-1 / 1e-2 (not integers, fall back) and from 1e309
      // (Infinity). Number('1e3') is 1000; parseInt('1e3') is 1, which would
      // abort live SMS after 1 ms and retry OTPs.
      expect(smsProviderTimeoutMs({ SMS_PROVIDER_TIMEOUT_MS: value })).toBe(
        expected,
      );
    },
  );
});
