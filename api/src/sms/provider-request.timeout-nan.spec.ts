import {
  DEFAULT_SMS_PROVIDER_TIMEOUT_MS,
  smsProviderTimeoutMs,
} from './provider-request';

describe('smsProviderTimeoutMs NaN env values', () => {
  it.each(['NaN', '+NaN'])(
    'falls back to 10 s for SMS_PROVIDER_TIMEOUT_MS=%p so setTimeout cannot abort live SMS immediately',
    (value) => {
      // Distinct from Infinity / +Infinity (a deadline that never fires) and
      // from 1e-1 (parseInt 1 ms). Number('NaN') and Number('+NaN') are NaN.
      // `NaN != 0` is true, and setTimeout(fn, NaN) fires at 0 ms, so dropping
      // isInteger for a nonzero check would abort live SMS immediately and
      // retry OTPs.
      expect(smsProviderTimeoutMs({ SMS_PROVIDER_TIMEOUT_MS: value })).toBe(
        DEFAULT_SMS_PROVIDER_TIMEOUT_MS,
      );
    },
  );
});
