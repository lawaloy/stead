import type { Attributes, Meter } from '@opentelemetry/api';
import { ObservabilityMetrics } from './metrics';

describe('ObservabilityMetrics', () => {
  let counters: Map<string, jest.Mock>;
  let histograms: Map<string, jest.Mock>;
  let meter: Meter;

  beforeEach(() => {
    counters = new Map();
    histograms = new Map();
    meter = {
      createCounter: jest.fn((name: string) => {
        const add = jest.fn();
        counters.set(name, add);
        return { add };
      }),
      createHistogram: jest.fn((name: string) => {
        const record = jest.fn();
        histograms.set(name, record);
        return { record };
      }),
    } as unknown as Meter;
  });

  it('tracks background task heartbeats and ignores skipped runs', () => {
    let clock = 1_000;
    const metrics = new ObservabilityMetrics(meter, () => clock);
    expect(metrics.startedAt).toBe(1_000);
    expect(metrics.heartbeat('data.retention')).toEqual({
      lastSuccessAt: null,
      lastFailureAt: null,
      consecutiveFailures: 0,
    });

    metrics.recordRetentionRun({ outcome: 'error', durationMs: 5 });
    clock = 2_000;
    metrics.recordRetentionRun({ outcome: 'error', durationMs: 5 });
    metrics.recordRetentionRun({ outcome: 'skipped', durationMs: 0 });
    expect(metrics.heartbeat('data.retention')).toEqual({
      lastSuccessAt: null,
      lastFailureAt: 2_000,
      consecutiveFailures: 2,
    });

    clock = 3_000;
    metrics.recordRetentionRun({ outcome: 'success', durationMs: 5 });
    metrics.recordSchedulerRun({ outcome: 'success', durationMs: 5 });
    metrics.recordNotificationPoll({ outcome: 'processed', durationMs: 5 });
    expect(metrics.heartbeat('data.retention')).toEqual({
      lastSuccessAt: 3_000,
      lastFailureAt: 2_000,
      consecutiveFailures: 0,
    });
    expect(metrics.heartbeat('alerts.scheduler').lastSuccessAt).toBe(3_000);
    expect(metrics.heartbeat('notifications.poll').lastSuccessAt).toBe(3_000);
    expect(counters.get('stead.retention.purge.count')).toHaveBeenCalledTimes(
      4,
    );
  });

  it('records counts and second-based durations with bounded attributes', () => {
    const metrics = new ObservabilityMetrics(meter);

    metrics.recordHttpRequest({
      method: 'GET',
      route: '/goals/:id',
      statusCode: 503,
      durationMs: 1_250,
    });
    metrics.recordNotificationJob({
      type: 'risk.alert',
      provider: 'termii',
      outcome: 'retry',
      durationMs: 250,
    });

    const httpAttributes: Attributes = {
      'http.request.method': 'GET',
      'http.route': '/goals/:id',
      'http.response.status_code': 503,
      'stead.outcome': 'error',
    };
    expect(
      counters.get('stead.http.server.request.count'),
    ).toHaveBeenCalledWith(1, httpAttributes);
    expect(
      histograms.get('stead.http.server.request.duration'),
    ).toHaveBeenCalledWith(1.25, httpAttributes);
    expect(counters.get('stead.notification.job.count')).toHaveBeenCalledWith(
      1,
      {
        'notification.type': 'risk.alert',
        'sms.provider': 'termii',
        'stead.outcome': 'retry',
      },
    );
  });

  it('treats client and auth HTTP failures as successful request outcomes', () => {
    const metrics = new ObservabilityMetrics(meter);

    metrics.recordHttpRequest({
      method: 'POST',
      route: '/auth/verify-otp',
      statusCode: 401,
      durationMs: 40,
    });
    metrics.recordHttpRequest({
      method: 'POST',
      route: '/auth/request-otp',
      statusCode: 429,
      durationMs: 12,
    });

    expect(
      counters.get('stead.http.server.request.count'),
    ).toHaveBeenCalledWith(1, {
      'http.request.method': 'POST',
      'http.route': '/auth/verify-otp',
      'http.response.status_code': 401,
      'stead.outcome': 'success',
    });
    expect(
      counters.get('stead.http.server.request.count'),
    ).toHaveBeenCalledWith(1, {
      'http.request.method': 'POST',
      'http.route': '/auth/request-otp',
      'http.response.status_code': 429,
      'stead.outcome': 'success',
    });
  });

  it('treats validation and forbidden HTTP statuses as success and 500 as error', () => {
    const metrics = new ObservabilityMetrics(meter);

    metrics.recordHttpRequest({
      method: 'POST',
      route: '/goals',
      statusCode: 400,
      durationMs: 8,
    });
    metrics.recordHttpRequest({
      method: 'GET',
      route: '/notifications/inspect',
      statusCode: 403,
      durationMs: 5,
    });
    metrics.recordHttpRequest({
      method: 'POST',
      route: '/auth/verify-otp',
      statusCode: 500,
      durationMs: 20,
    });

    expect(
      counters.get('stead.http.server.request.count'),
    ).toHaveBeenCalledWith(1, {
      'http.request.method': 'POST',
      'http.route': '/goals',
      'http.response.status_code': 400,
      'stead.outcome': 'success',
    });
    expect(
      counters.get('stead.http.server.request.count'),
    ).toHaveBeenCalledWith(1, {
      'http.request.method': 'GET',
      'http.route': '/notifications/inspect',
      'http.response.status_code': 403,
      'stead.outcome': 'success',
    });
    expect(
      counters.get('stead.http.server.request.count'),
    ).toHaveBeenCalledWith(1, {
      'http.request.method': 'POST',
      'http.route': '/auth/verify-otp',
      'http.response.status_code': 500,
      'stead.outcome': 'error',
    });
  });

  it('never records negative or non-finite durations', () => {
    const metrics = new ObservabilityMetrics(meter);

    metrics.recordNotificationPoll({ outcome: 'empty', durationMs: -10 });
    metrics.recordSchedulerRun({ outcome: 'error', durationMs: Infinity });

    expect(
      histograms.get('stead.notification.poll.duration'),
    ).toHaveBeenCalledWith(0, { 'stead.outcome': 'empty' });
    expect(
      histograms.get('stead.alert.scheduler.run.duration'),
    ).toHaveBeenCalledWith(0, { 'stead.outcome': 'error' });
  });

  it('records SMS provider attempts with kind, provider, and outcome', () => {
    const metrics = new ObservabilityMetrics(meter);

    metrics.recordProviderRequest({
      provider: 'termii',
      kind: 'otp',
      outcome: 'error',
      durationMs: 400,
    });

    expect(
      counters.get('stead.sms.provider.request.count'),
    ).toHaveBeenCalledWith(1, {
      'notification.kind': 'otp',
      'sms.provider': 'termii',
      'stead.outcome': 'error',
    });
    expect(
      histograms.get('stead.sms.provider.request.duration'),
    ).toHaveBeenCalledWith(0.4, {
      'notification.kind': 'otp',
      'sms.provider': 'termii',
      'stead.outcome': 'error',
    });
  });

  it('counts accepted-but-unconfirmed SMS sends on their own counter', () => {
    const metrics = new ObservabilityMetrics(meter);

    metrics.recordUnconfirmedDelivery({
      provider: 'twilio',
      type: 'otp.requested',
    });

    expect(
      counters.get('stead.sms.provider.unconfirmed.count'),
    ).toHaveBeenCalledWith(1, {
      'notification.type': 'otp.requested',
      'sms.provider': 'twilio',
    });
  });
});
