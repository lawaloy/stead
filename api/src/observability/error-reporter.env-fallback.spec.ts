import { ErrorReporter } from './error-reporter';

const dsn = 'https://publickey@o1.ingest.example.invalid/42';

describe('ErrorReporter environment and release fallbacks', () => {
  it('uses a trimmed SENTRY_ENVIRONMENT when it is set', () => {
    const reporter = new ErrorReporter(
      { SENTRY_DSN: dsn, SENTRY_ENVIRONMENT: ' production ' },
      jest.fn(),
    );
    expect(
      reporter.buildEvent(new Error('x'), { operation: 'http.request' })
        .environment,
    ).toBe('production');
  });

  it('falls back from an empty or whitespace SENTRY_ENVIRONMENT to NODE_ENV', () => {
    for (const SENTRY_ENVIRONMENT of ['', '  ']) {
      const reporter = new ErrorReporter(
        { SENTRY_DSN: dsn, SENTRY_ENVIRONMENT, NODE_ENV: 'test' },
        jest.fn(),
      );
      expect(
        reporter.buildEvent(new Error('x'), { operation: 'http.request' })
          .environment,
      ).toBe('test');
    }
  });

  it('defaults environment to development when neither Sentry nor NODE_ENV is set', () => {
    const reporter = new ErrorReporter({ SENTRY_DSN: dsn }, jest.fn());
    expect(
      reporter.buildEvent(new Error('x'), { operation: 'http.request' })
        .environment,
    ).toBe('development');
  });

  it('omits release when SENTRY_RELEASE is empty or whitespace', () => {
    for (const SENTRY_RELEASE of ['', '  ']) {
      const reporter = new ErrorReporter(
        { SENTRY_DSN: dsn, SENTRY_RELEASE },
        jest.fn(),
      );
      expect(
        reporter.buildEvent(new Error('x'), { operation: 'http.request' })
          .release,
      ).toBeUndefined();
    }
  });

  it('uses a trimmed SENTRY_RELEASE', () => {
    const reporter = new ErrorReporter(
      { SENTRY_DSN: dsn, SENTRY_RELEASE: ' api@1.2.3 ' },
      jest.fn(),
    );
    expect(
      reporter.buildEvent(new Error('x'), { operation: 'http.request' })
        .release,
    ).toBe('api@1.2.3');
  });
});
