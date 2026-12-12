import { envSchema } from './env.schema';

describe('envSchema pilot hardening bounds', () => {
  const requiredEnv = {
    DATABASE_URL: 'postgresql://stead:stead@localhost:5432/stead',
    JWT_SECRET: 'a-secret-with-16-chars',
    AUTH_DEVICE_IDENTIFIER_SECRET: 'a-device-identifier-secret-32chars',
    NOTIFICATION_PAYLOAD_ENCRYPTION_KEY: 'a-notification-encryption-key-32ch',
    AUTH_OTP_VERIFICATION_ENCRYPTION_KEY: 'an-otp-verification-key-32-chars!!',
    SMS_PROVIDER: 'dev',
  };

  it('defaults data retention to 30 days and rejects 0 or more than 3650', () => {
    expect(
      (envSchema.validate(requiredEnv).value as Record<string, unknown>)
        .DATA_RETENTION_DAYS,
    ).toBe(30);

    expect(
      envSchema.validate({ ...requiredEnv, DATA_RETENTION_DAYS: 1 }).error,
    ).toBeUndefined();
    expect(
      envSchema.validate({ ...requiredEnv, DATA_RETENTION_DAYS: 3650 }).error,
    ).toBeUndefined();

    expect(
      envSchema.validate({ ...requiredEnv, DATA_RETENTION_DAYS: 0 }).error
        ?.message,
    ).toContain('DATA_RETENTION_DAYS');
    expect(
      envSchema.validate({ ...requiredEnv, DATA_RETENTION_DAYS: 3651 }).error
        ?.message,
    ).toContain('DATA_RETENTION_DAYS');
  });

  it('defaults PDF queue wait to 2 s and rejects concurrency, queue, and wait outside their ranges', () => {
    expect(
      (envSchema.validate(requiredEnv).value as Record<string, unknown>)
        .STATEMENT_PDF_QUEUE_WAIT_MS,
    ).toBe(2_000);
    expect(
      (envSchema.validate(requiredEnv).value as Record<string, unknown>)
        .STATEMENT_PDF_CONCURRENCY,
    ).toBeUndefined();
    expect(
      (envSchema.validate(requiredEnv).value as Record<string, unknown>)
        .STATEMENT_PDF_QUEUE_LIMIT,
    ).toBeUndefined();

    expect(
      envSchema.validate({
        ...requiredEnv,
        STATEMENT_PDF_CONCURRENCY: 1,
        STATEMENT_PDF_QUEUE_LIMIT: 0,
        STATEMENT_PDF_QUEUE_WAIT_MS: 0,
      }).error,
    ).toBeUndefined();
    expect(
      envSchema.validate({
        ...requiredEnv,
        STATEMENT_PDF_CONCURRENCY: 64,
        STATEMENT_PDF_QUEUE_LIMIT: 1_000,
        STATEMENT_PDF_QUEUE_WAIT_MS: 10_000,
      }).error,
    ).toBeUndefined();

    const result = envSchema.validate(
      {
        ...requiredEnv,
        STATEMENT_PDF_CONCURRENCY: 65,
        STATEMENT_PDF_QUEUE_LIMIT: 1_001,
        STATEMENT_PDF_QUEUE_WAIT_MS: 10_001,
      },
      { abortEarly: false },
    );
    const details = result.error?.details.map((detail) => detail.message) ?? [];
    expect(
      details.some((message) => message.includes('STATEMENT_PDF_CONCURRENCY')),
    ).toBe(true);
    expect(
      details.some((message) => message.includes('STATEMENT_PDF_QUEUE_LIMIT')),
    ).toBe(true);
    expect(
      details.some((message) =>
        message.includes('STATEMENT_PDF_QUEUE_WAIT_MS'),
      ),
    ).toBe(true);
    expect(
      envSchema.validate({ ...requiredEnv, STATEMENT_PDF_CONCURRENCY: 0 }).error
        ?.message,
    ).toContain('STATEMENT_PDF_CONCURRENCY');
  });
});
