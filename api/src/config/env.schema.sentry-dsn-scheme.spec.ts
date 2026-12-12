import { envSchema } from './env.schema';

const baseEnvironment = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://localhost/stead',
  JWT_SECRET: 'jwt-secret-value-long-enough',
  AUTH_DEVICE_IDENTIFIER_SECRET: 'device-secret-value-at-least-32-characters',
  NOTIFICATION_PAYLOAD_ENCRYPTION_KEY:
    'notification-secret-value-at-least-32-characters',
  AUTH_OTP_VERIFICATION_ENCRYPTION_KEY:
    'otp-verification-secret-value-at-least-32-characters',
  SMS_PROVIDER: 'dev',
};

describe('SENTRY_DSN URI schemes', () => {
  it('accepts http and https DSNs for self-hosted collectors', () => {
    for (const SENTRY_DSN of [
      'https://key@o1.example.invalid/42',
      'http://key@sentry.internal/42',
    ]) {
      expect(
        envSchema.validate({ ...baseEnvironment, SENTRY_DSN }).error,
      ).toBeUndefined();
    }
  });

  it.each([
    ['javascript:alert(1)'],
    ['file:///etc/passwd'],
    ['ftp://key@o1.example.invalid/42'],
  ])('rejects a %s SENTRY_DSN', (SENTRY_DSN) => {
    expect(
      envSchema.validate({ ...baseEnvironment, SENTRY_DSN }).error?.message,
    ).toContain('SENTRY_DSN');
  });
});
