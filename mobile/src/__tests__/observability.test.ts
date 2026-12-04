import * as Sentry from '@sentry/react-native';
import {
  initializeObservability,
  reportError,
  resetObservabilityForTests,
} from '../lib/observability';

jest.mock('../lib/env', () => ({
  env: {
    EXPO_PUBLIC_SENTRY_DSN: 'https://public@example.invalid/1',
    EXPO_PUBLIC_APP_ENV: 'test',
    EXPO_PUBLIC_SENTRY_TRACES_SAMPLE_RATE: 0,
  },
}));

describe('mobile observability', () => {
  beforeEach(() => {
    resetObservabilityForTests();
    jest.clearAllMocks();
  });

  it('initializes Sentry once without default PII', () => {
    expect(initializeObservability()).toBe(true);
    expect(initializeObservability()).toBe(true);

    expect(Sentry.init).toHaveBeenCalledTimes(1);
    expect(Sentry.init).toHaveBeenCalledWith(
      expect.objectContaining({
        dsn: 'https://public@example.invalid/1',
        environment: 'test',
        sendDefaultPii: false,
        tracesSampleRate: 0,
      }),
    );
  });

  it('reports only a safe error and allowlisted context', () => {
    const source = Object.assign(new Error('phone=+2348012345678'), {
      details: { accessToken: 'secret' },
    });
    source.name = 'phone=+2348012345678';
    source.stack = 'phone=+2348012345678\n    at operation (app.ts:1:2)';

    expect(
      reportError(source, {
        area: 'api',
        operation: 'GET',
        requestId: 'request_1',
        route: '/goals/:id',
        statusCode: 503,
      }),
    ).toBe('event-id');

    expect(Sentry.captureException).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'ApiError',
        message: 'API request failed',
        stack: expect.stringContaining('at operation (app.ts:1:2)') as unknown,
      }),
      {
        tags: { area: 'api', operation: 'GET' },
        extra: {
          requestId: 'request_1',
          route: '/goals/:id',
          statusCode: 503,
        },
      },
    );
    expect(
      JSON.stringify((Sentry.captureException as jest.Mock).mock.calls),
    ).not.toContain('+2348012345678');
  });

  it('does not leak raw non-Error sources or stackless secrets into Sentry', () => {
    expect(
      reportError('phone=+2348012345678', {
        area: 'api',
        operation: 'POST',
        route: '/auth/verify-otp',
      }),
    ).toBe('event-id');

    const stackless = new Error('otp=123456');
    stackless.stack = undefined;
    expect(
      reportError(stackless, {
        area: 'app',
        operation: 'completeAuth',
      }),
    ).toBe('event-id');

    const captured = (Sentry.captureException as jest.Mock).mock.calls;
    expect(captured[0]?.[0]).toMatchObject({
      name: 'ApiError',
      message: 'API request failed',
    });
    expect(captured[1]?.[0]).toMatchObject({
      name: 'ApplicationError',
      message: 'Application error',
    });
    expect(JSON.stringify(captured)).not.toContain('+2348012345678');
    expect(JSON.stringify(captured)).not.toContain('123456');
  });

  it('strips request and breadcrumb payloads before sending', () => {
    initializeObservability();
    const options = (Sentry.init as jest.Mock).mock.calls[0]?.[0] as {
      beforeSend: (event: Record<string, unknown>) => Record<string, unknown>;
    };

    expect(
      options.beforeSend({
        user: { id: 'user_1' },
        request: {
          cookies: 'session=secret',
          data: { otp: '123456' },
          headers: { authorization: 'Bearer secret' },
          query_string: 'phone=1234',
          url: '/auth/verify-otp',
        },
        breadcrumbs: [
          {
            message: 'request phone=1234',
            data: { token: 'secret' },
          },
        ],
      }),
    ).toEqual({
      user: undefined,
      request: {
        cookies: undefined,
        data: undefined,
        headers: undefined,
        query_string: undefined,
        url: undefined,
      },
      breadcrumbs: undefined,
    });
  });

  it('scrubs messages and context from automatically captured errors', () => {
    initializeObservability();
    const options = (Sentry.init as jest.Mock).mock.calls[0]?.[0] as {
      beforeSend: (event: Record<string, unknown>) => Record<string, unknown>;
    };

    const scrubbed = options.beforeSend({
      message: 'otp 123456 for +2348012345678',
      exception: {
        values: [
          {
            type: 'TypeError',
            value: 'Cannot read note "School fees for Ada" of +2348012345678',
            stacktrace: { frames: [{ function: 'save' }] },
          },
          { type: 'token=abc.def', value: 'Bearer eyJhbGciOi' },
          { type: 'ApiError', value: 'API request failed' },
        ],
      },
      extra: { requestId: 'request_1', phone: '+2348012345678', otp: '1' },
    });

    expect(scrubbed).toEqual({
      message: 'Redacted message',
      exception: {
        values: [
          {
            type: 'TypeError',
            value: 'Redacted error',
            stacktrace: { frames: [{ function: 'save' }] },
          },
          { type: 'Error', value: 'Redacted error' },
          { type: 'ApiError', value: 'API request failed' },
        ],
      },
      extra: { requestId: 'request_1' },
    });
    for (const secret of ['123456', '+2348012345678', 'Ada', 'eyJhbGciOi']) {
      expect(JSON.stringify(scrubbed)).not.toContain(secret);
    }
  });
});
