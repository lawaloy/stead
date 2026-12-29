import { HttpException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiThrottleGuard } from './api-throttle.guard';

describe('ApiThrottleGuard', () => {
  const previousLimit = process.env.API_THROTTLE_LIMIT;
  const previousTtl = process.env.API_THROTTLE_TTL_MS;

  afterEach(() => {
    if (previousLimit === undefined) delete process.env.API_THROTTLE_LIMIT;
    else process.env.API_THROTTLE_LIMIT = previousLimit;
    if (previousTtl === undefined) delete process.env.API_THROTTLE_TTL_MS;
    else process.env.API_THROTTLE_TTL_MS = previousTtl;
  });

  const createContext = (path = '/dashboard/stability') => {
    const headers: Record<string, string> = {};
    const response = {
      setHeader: (name: string, value: string) => {
        headers[name] = value;
      },
    };
    return {
      headers,
      context: {
        switchToHttp: () => ({
          getRequest: () => ({
            path,
            url: path,
            ip: '203.0.113.10',
            headers: {},
            socket: { remoteAddress: '203.0.113.10' },
          }),
          getResponse: () => response,
        }),
      },
    };
  };

  it('allows traffic under the configured limit', () => {
    process.env.API_THROTTLE_LIMIT = '2';
    process.env.API_THROTTLE_TTL_MS = '60000';
    const guard = new ApiThrottleGuard({
      get: (key: string) =>
        key === 'API_THROTTLE_LIMIT'
          ? 2
          : key === 'API_THROTTLE_TTL_MS'
            ? 60_000
            : undefined,
    } as ConfigService);
    expect(guard.canActivate(createContext().context as never)).toBe(true);
    expect(guard.canActivate(createContext().context as never)).toBe(true);
  });

  it('returns 429 with Retry-After after the limit is exceeded', () => {
    process.env.API_THROTTLE_LIMIT = '1';
    process.env.API_THROTTLE_TTL_MS = '60000';
    const guard = new ApiThrottleGuard({
      get: (key: string) =>
        key === 'API_THROTTLE_LIMIT'
          ? 1
          : key === 'API_THROTTLE_TTL_MS'
            ? 60_000
            : undefined,
    } as ConfigService);
    expect(guard.canActivate(createContext().context as never)).toBe(true);
    const blocked = createContext();
    try {
      guard.canActivate(blocked.context as never);
      throw new Error('expected throttle');
    } catch (error) {
      expect(error).toBeInstanceOf(HttpException);
      expect((error as HttpException).getStatus()).toBe(429);
      expect(blocked.headers['Retry-After']).toEqual(expect.any(String));
    }
  });

  it('keys forwarded clients separately and skips the root path', () => {
    process.env.API_THROTTLE_LIMIT = '1';
    process.env.API_THROTTLE_TTL_MS = '60000';
    const guard = new ApiThrottleGuard({
      get: (key: string) =>
        key === 'API_THROTTLE_LIMIT'
          ? 1
          : key === 'API_THROTTLE_TTL_MS'
            ? 60_000
            : undefined,
    } as ConfigService);
    const forwarded = {
      switchToHttp: () => ({
        getRequest: () => ({
          path: '/goals',
          url: '/goals',
          ip: '203.0.113.10',
          headers: { 'x-forwarded-for': '198.51.100.20, 203.0.113.10' },
          socket: { remoteAddress: '203.0.113.10' },
        }),
        getResponse: () => ({ setHeader: () => undefined }),
      }),
    };
    expect(guard.canActivate(forwarded as never)).toBe(true);
    expect(guard.canActivate(createContext('/').context as never)).toBe(true);
  });

  it('falls back to default limits and an unknown client key', () => {
    delete process.env.API_THROTTLE_LIMIT;
    delete process.env.API_THROTTLE_TTL_MS;
    const guard = new ApiThrottleGuard({
      get: () => undefined,
    } as unknown as ConfigService);
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({
          url: '/goals',
          headers: {},
          socket: {},
        }),
        getResponse: () => ({ setHeader: () => undefined }),
      }),
    };
    expect(guard.canActivate(context as never)).toBe(true);
  });

  it('does not throttle health checks', () => {
    const guard = new ApiThrottleGuard({
      get: () => 1,
    } as unknown as ConfigService);
    expect(guard.canActivate(createContext('/health').context as never)).toBe(
      true,
    );
    expect(
      guard.canActivate(createContext('/health/ready').context as never),
    ).toBe(true);
  });
});
