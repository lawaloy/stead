import { ErrorReporter, parseSentryDsn } from './error-reporter';

describe('parseSentryDsn http collectors', () => {
  it('keeps the http scheme on the envelope URL for self-hosted collectors', () => {
    const dsn = 'http://publickey@sentry.internal/42';
    expect(parseSentryDsn(dsn)).toEqual({
      url: 'http://sentry.internal/api/42/envelope/',
      auth: 'Sentry sentry_version=7, sentry_client=stead-api/1.0, sentry_key=publickey',
      dsn,
    });
  });

  it('does not rewrite an http DSN to https', () => {
    expect(
      parseSentryDsn('http://publickey@sentry.internal:9000/region/42').url,
    ).toBe('http://sentry.internal:9000/region/api/42/envelope/');
  });

  it('trims surrounding whitespace before parsing a DSN', () => {
    const send = jest.fn();
    const reporter = new ErrorReporter(
      {
        SENTRY_DSN: '  http://publickey@sentry.internal/42  ',
      },
      send,
    );
    expect(reporter.enabled).toBe(true);
    expect(send).not.toHaveBeenCalled();
  });
});
