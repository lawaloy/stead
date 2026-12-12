import { parseSentryDsn } from './error-reporter';

describe('parseSentryDsn path and project id', () => {
  it('rejects a DSN that has a public key but no project id', () => {
    expect(() =>
      parseSentryDsn('https://publickey@o1.ingest.example.invalid'),
    ).toThrow('SENTRY_DSN must include a public key and project ID');
  });

  it('keeps a self-hosted path prefix in the envelope URL', () => {
    expect(
      parseSentryDsn('https://publickey@sentry.example.invalid/region/42'),
    ).toEqual({
      url: 'https://sentry.example.invalid/region/api/42/envelope/',
      auth: 'Sentry sentry_version=7, sentry_client=stead-api/1.0, sentry_key=publickey',
      dsn: 'https://publickey@sentry.example.invalid/region/42',
    });
  });

  it('does not put DSN userinfo on the envelope URL', () => {
    const parsed = parseSentryDsn(
      'https://publickey:secret@o1.ingest.example.invalid/42',
    );
    expect(parsed.url).toBe(
      'https://o1.ingest.example.invalid/api/42/envelope/',
    );
    expect(parsed.url).not.toContain('secret');
    expect(parsed.auth).toContain('sentry_key=publickey');
  });
});
