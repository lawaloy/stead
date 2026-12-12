import { smsProviderTimeoutMs } from './provider-request';

describe('smsProviderTimeoutMs leading-plus decimal-integer env values', () => {
  it.each([
    ['+1.0', 1],
    ['+2.0', 2],
  ])(
    'honors SMS_PROVIDER_TIMEOUT_MS=%p as %p ms so a combined +Infinity and 1.5 denylist cannot drop a 1 ms live deadline',
    (value, expected) => {
      // Distinct from +1 / +2 (no decimal) and from 1.0 / 2.0 (no plus).
      // Number('+1.0') is 1 and isInteger(1) is true. Dropping any value that
      // contains '+' to reject +Infinity, or '.' to reject 1.5, would leave
      // live SMS without a 1 ms deadline.
      expect(smsProviderTimeoutMs({ SMS_PROVIDER_TIMEOUT_MS: value })).toBe(
        expected,
      );
    },
  );
});
