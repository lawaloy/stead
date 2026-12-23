import { smsProviderTimeoutMs } from './provider-request';

describe('smsProviderTimeoutMs decimal-integer env values', () => {
  it.each([
    ['1.0', 1],
    ['2.0', 2],
  ])(
    'honors SMS_PROVIDER_TIMEOUT_MS=%p as %p ms so a 1.5-style denylist cannot drop a 1 ms live deadline',
    (value, expected) => {
      // Distinct from 1.5 (not an integer, falls back to 10 s) and from
      // scientific 1e3 / 2e3 (1000 / 2000 ms). Number('1.0') is 1 and
      // isInteger(1) is true. Dropping the integer check would still arm 1 ms
      // here, but a denylist of '1.5' must not also drop '1.0'.
      expect(smsProviderTimeoutMs({ SMS_PROVIDER_TIMEOUT_MS: value })).toBe(
        expected,
      );
    },
  );
});
