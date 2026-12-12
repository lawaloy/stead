import { envSchema } from './env.schema';

describe('envSchema SMS provider timeout bounds', () => {
  const requiredEnv = {
    DATABASE_URL: 'postgresql://stead:stead@localhost:5432/stead',
    JWT_SECRET: 'a-secret-with-16-chars',
    AUTH_DEVICE_IDENTIFIER_SECRET: 'a-device-identifier-secret-32chars',
    NOTIFICATION_PAYLOAD_ENCRYPTION_KEY: 'a-notification-encryption-key-32ch',
    AUTH_OTP_VERIFICATION_ENCRYPTION_KEY: 'an-otp-verification-key-32-chars!!',
    SMS_PROVIDER: 'dev',
  };

  it('defaults SMS_PROVIDER_TIMEOUT_MS to 10 s and rejects values outside 1–60 s', () => {
    expect(
      (envSchema.validate(requiredEnv).value as Record<string, unknown>)
        .SMS_PROVIDER_TIMEOUT_MS,
    ).toBe(10_000);

    expect(
      envSchema.validate({ ...requiredEnv, SMS_PROVIDER_TIMEOUT_MS: 1_000 })
        .error,
    ).toBeUndefined();
    expect(
      envSchema.validate({ ...requiredEnv, SMS_PROVIDER_TIMEOUT_MS: 60_000 })
        .error,
    ).toBeUndefined();

    expect(
      envSchema.validate({ ...requiredEnv, SMS_PROVIDER_TIMEOUT_MS: 999 }).error
        ?.message,
    ).toContain('SMS_PROVIDER_TIMEOUT_MS');
    expect(
      envSchema.validate({ ...requiredEnv, SMS_PROVIDER_TIMEOUT_MS: 60_001 })
        .error?.message,
    ).toContain('SMS_PROVIDER_TIMEOUT_MS');
  });
});
