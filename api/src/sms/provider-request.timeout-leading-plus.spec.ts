import { smsProviderTimeoutMs } from './provider-request';

describe('smsProviderTimeoutMs leading-plus integer env values', () => {
  it.each([
    ['+1', 1],
    ['+2', 2],
  ])(
    'honors SMS_PROVIDER_TIMEOUT_MS=%p as %p ms so a +Infinity denylist cannot drop a 1 ms live deadline',
    (value, expected) => {
      // Distinct from +Infinity (not an integer, falls back to 10 s) and from
      // 1.0 / 2.0 (decimal integers). Number('+1') is 1 and isInteger(1) is
      // true. Dropping any value that contains '+' to reject +Infinity would
      // leave live SMS without a 1 ms deadline.
      expect(smsProviderTimeoutMs({ SMS_PROVIDER_TIMEOUT_MS: value })).toBe(
        expected,
      );
    },
  );
});
