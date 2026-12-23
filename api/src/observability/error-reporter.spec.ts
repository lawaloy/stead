import { ErrorReporter, parseSentryDsn } from './error-reporter';

describe('ErrorReporter', () => {
  const dsn = 'https://publickey@o1.ingest.example.invalid/42';

  it('is disabled and makes no network call without a DSN', async () => {
    const send = jest.fn();
    for (const environment of [{}, { SENTRY_DSN: '' }, { SENTRY_DSN: '  ' }]) {
      const reporter = new ErrorReporter(environment, send);
      expect(reporter.enabled).toBe(false);
      await reporter.capture(new Error('boom'), { operation: 'http.request' });
    }
    expect(send).not.toHaveBeenCalled();
  });

  it('labels background failures with a fixed message and bounded job context', () => {
    const reporter = new ErrorReporter({ SENTRY_DSN: dsn }, jest.fn());
    const event = reporter.buildEvent(
      new RangeError('phone=+2348012345678 failed'),
      {
        operation: 'notifications.job',
        background: true,
        jobType: 'otp.requested',
        terminal: true,
      },
    );

    expect(event.tags).toEqual({ operation: 'notifications.job' });
    expect(event.extra).toMatchObject({
      jobType: 'otp.requested',
      terminal: true,
    });
    expect(event.exception.values[0]).toMatchObject({
      type: 'RangeError',
      value: 'Background task failed',
    });
    expect(JSON.stringify(event)).not.toContain('+234');
  });

  it('reports an unconfirmed SMS send as a warning with a fixed message', () => {
    const reporter = new ErrorReporter({ SENTRY_DSN: dsn }, jest.fn());
    const event = reporter.buildEvent(
      new Error('to=+2348012345678 code=481516'),
      {
        operation: 'notifications.job',
        background: true,
        jobType: 'otp.requested',
        provider: 'termii',
        condition: 'sms_delivery_unconfirmed',
      },
    );

    expect(event.level).toBe('warning');
    expect(event.extra).toMatchObject({
      jobType: 'otp.requested',
      provider: 'termii',
    });
    expect(event.exception.values[0]).toMatchObject({
      type: 'Error',
      value: 'SMS provider accepted without a message ID',
    });
    expect(JSON.stringify(event)).not.toMatch(/2348012345678|481516/);
  });

  it('derives the envelope endpoint and public-key auth from the DSN', () => {
    expect(parseSentryDsn(dsn)).toEqual({
      url: 'https://o1.ingest.example.invalid/api/42/envelope/',
      auth: 'Sentry sentry_version=7, sentry_client=stead-api/1.0, sentry_key=publickey',
      dsn,
    });
    expect(() => parseSentryDsn('https://example.invalid/42')).toThrow(
      'SENTRY_DSN must include a public key and project ID',
    );
  });

  it('sends only a fixed message, class name, frames, and allowlisted context', async () => {
    const send = jest.fn().mockResolvedValue({ ok: true });
    const reporter = new ErrorReporter(
      {
        SENTRY_DSN: dsn,
        SENTRY_ENVIRONMENT: 'production',
        SENTRY_RELEASE: 'api@1.2.3',
      },
      send,
    );
    const error = Object.assign(
      new TypeError(
        'phone=+2348012345678 otp=123456 token=eyJhbGciOi note=Rent to Ada',
      ),
      { response: { authorization: 'Bearer secret' } },
    );
    error.stack = [
      `TypeError: ${error.message}`,
      '    at GoalsService.update (/app/dist/goals/goals.service.js:10:5)',
      '    at /app/node_modules/@nestjs/core/router.js:1:2',
    ].join('\n');

    await reporter.capture(error, {
      operation: 'http.request',
      requestId: 'request_1',
      route: '/goals/:id',
      statusCode: 500,
    });

    expect(send).toHaveBeenCalledTimes(1);
    const [url, init] = send.mock.calls[0] as [
      string,
      { headers: Record<string, string>; body: string },
    ];
    expect(url).toBe('https://o1.ingest.example.invalid/api/42/envelope/');
    expect(init.headers['X-Sentry-Auth']).toContain('sentry_key=publickey');
    const event = JSON.parse(init.body.split('\n')[2]) as Record<
      string,
      unknown
    >;
    expect(event).toMatchObject({
      level: 'error',
      environment: 'production',
      release: 'api@1.2.3',
      tags: { operation: 'http.request' },
      extra: { requestId: 'request_1', route: '/goals/:id', statusCode: 500 },
      exception: {
        values: [
          {
            type: 'TypeError',
            value: 'Unhandled API error',
            stacktrace: {
              frames: [
                {
                  filename: '/app/node_modules/@nestjs/core/router.js',
                  in_app: false,
                },
                {
                  function: 'GoalsService.update',
                  filename: '/app/dist/goals/goals.service.js',
                  lineno: 10,
                  colno: 5,
                  in_app: true,
                },
              ],
            },
          },
        ],
      },
    });
    for (const secret of ['+2348012345678', '123456', 'eyJhbGciOi', 'Ada']) {
      expect(init.body).not.toContain(secret);
    }
    expect(init.body).not.toContain('Bearer');
  });

  it('replaces a non-identifier error name and swallows delivery failures', async () => {
    const send = jest.fn().mockRejectedValue(new Error('network down'));
    const reporter = new ErrorReporter({ SENTRY_DSN: dsn }, send);
    const error = new Error('x');
    error.name = 'phone +2348012345678';

    await expect(
      reporter.capture(error, { operation: 'http.request' }),
    ).resolves.toBeUndefined();
    const body = (send.mock.calls[0] as [string, { body: string }])[1].body;
    expect(body).not.toContain('+2348012345678');
    expect(JSON.parse(body.split('\n')[2])).toMatchObject({
      exception: { values: [{ type: 'Error' }] },
    });
  });
});
