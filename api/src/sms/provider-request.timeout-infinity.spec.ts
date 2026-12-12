import {
  DEFAULT_SMS_PROVIDER_TIMEOUT_MS,
  smsProviderTimeoutMs,
} from './provider-request';

describe('smsProviderTimeoutMs non-finite env values', () => {
  it.each(['Infinity', '-Infinity'])(
    'falls back to 10 s for SMS_PROVIDER_TIMEOUT_MS=%p so a stalled provider cannot hang the serial worker',
    (value) => {
      // Distinct from 0 / -1 / '' / 1.5 / abc: Infinity is a number Number()
      // accepts, and Infinity > 0. Dropping the isInteger check would arm a
      // deadline that never fires and block the serial SMS worker forever.
      expect(smsProviderTimeoutMs({ SMS_PROVIDER_TIMEOUT_MS: value })).toBe(
        DEFAULT_SMS_PROVIDER_TIMEOUT_MS,
      );
    },
  );
});
