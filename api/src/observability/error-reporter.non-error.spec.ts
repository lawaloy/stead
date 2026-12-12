import { ErrorReporter } from './error-reporter';

const dsn = 'https://publickey@o1.ingest.example.invalid/42';

describe('ErrorReporter non-Error values and stack frames', () => {
  const reporter = () => new ErrorReporter({ SENTRY_DSN: dsn }, jest.fn());

  it('does not put a thrown string into the Sentry payload', () => {
    const event = reporter().buildEvent('phone=+2348012345678 otp=123456', {
      operation: 'http.request',
    });
    expect(event.exception.values[0]).toEqual({
      type: 'Error',
      value: 'Unhandled API error',
      stacktrace: undefined,
    });
    expect(JSON.stringify(event)).not.toMatch(/2348012345678|123456/);
  });

  it('omits stacktrace when the error has no stack or no matching frames', () => {
    const stackless = new Error('otp=123456');
    stackless.stack = undefined;
    expect(
      reporter().buildEvent(stackless, { operation: 'http.request' }).exception
        .values[0].stacktrace,
    ).toBeUndefined();

    const unmatched = new Error('x');
    unmatched.stack = 'Error: x\n    not a V8 frame';
    expect(
      reporter().buildEvent(unmatched, { operation: 'http.request' }).exception
        .values[0].stacktrace,
    ).toBeUndefined();
    expect(
      JSON.stringify(
        reporter().buildEvent(stackless, { operation: 'http.request' }),
      ),
    ).not.toContain('123456');
  });

  it('parses CRLF stacks and names anonymous frames', () => {
    const error = new Error('x');
    error.stack = [
      'Error: x',
      '    at /app/dist/goals.service.js:10:5',
      '    at Object.<anonymous> (/app/node_modules/pkg.js:1:2)',
    ].join('\r\n');

    expect(
      reporter().buildEvent(error, { operation: 'http.request' }).exception
        .values[0].stacktrace,
    ).toEqual({
      frames: [
        {
          function: 'Object.<anonymous>',
          filename: '/app/node_modules/pkg.js',
          lineno: 1,
          colno: 2,
          in_app: false,
        },
        {
          function: '?',
          filename: '/app/dist/goals.service.js',
          lineno: 10,
          colno: 5,
          in_app: true,
        },
      ],
    });
  });
});
