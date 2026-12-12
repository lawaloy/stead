import { parseSentryDsn } from './error-reporter';

describe('parseSentryDsn host port', () => {
  it('keeps a non-default port on the envelope URL', () => {
    const dsn = 'https://publickey@sentry.example.invalid:8443/42';
    expect(parseSentryDsn(dsn)).toEqual({
      url: 'https://sentry.example.invalid:8443/api/42/envelope/',
      auth: 'Sentry sentry_version=7, sentry_client=stead-api/1.0, sentry_key=publickey',
      dsn,
    });
  });

  it('keeps a self-hosted path prefix together with a non-default port', () => {
    expect(
      parseSentryDsn('https://publickey@sentry.example.invalid:8443/region/42')
        .url,
    ).toBe('https://sentry.example.invalid:8443/region/api/42/envelope/');
  });
});
