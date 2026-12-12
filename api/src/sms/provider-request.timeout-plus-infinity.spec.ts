import {
  DEFAULT_SMS_PROVIDER_TIMEOUT_MS,
  smsProviderTimeoutMs,
} from './provider-request';

describe('smsProviderTimeoutMs plus-prefixed Infinity', () => {
  it('falls back to 10 s for SMS_PROVIDER_TIMEOUT_MS=+Infinity so a stalled provider cannot hang the serial worker', () => {
    // Distinct from the Infinity / -Infinity tokens: Number('+Infinity') is
    // Infinity. A denylist of those two tokens would still arm a deadline
    // that never fires (`Infinity > 0`) and block the serial SMS worker.
    expect(smsProviderTimeoutMs({ SMS_PROVIDER_TIMEOUT_MS: '+Infinity' })).toBe(
      DEFAULT_SMS_PROVIDER_TIMEOUT_MS,
    );
  });
});
