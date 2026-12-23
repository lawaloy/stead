import type { Meter } from '@opentelemetry/api';
import { ObservabilityMetrics } from './metrics';

describe('ObservabilityMetrics empty poll heartbeats', () => {
  let meter: Meter;

  beforeEach(() => {
    meter = {
      createCounter: jest.fn(() => ({ add: jest.fn() })),
      createHistogram: jest.fn(() => ({ record: jest.fn() })),
    } as unknown as Meter;
  });

  it('treats an empty poll as a success so an idle queue stays healthy', () => {
    // Distinct from processed/error/skipped: the consumer polls every 300 ms
    // and is usually empty. If empty did not reset consecutiveFailures, a
    // quiet queue would look dead after the 60 s silence window.
    let clock = 1_000;
    const metrics = new ObservabilityMetrics(meter, () => clock);

    metrics.recordNotificationPoll({ outcome: 'error', durationMs: 5 });
    expect(metrics.heartbeat('notifications.poll')).toEqual({
      lastSuccessAt: null,
      lastFailureAt: 1_000,
      consecutiveFailures: 1,
    });

    clock = 2_000;
    metrics.recordNotificationPoll({ outcome: 'empty', durationMs: 1 });

    expect(metrics.heartbeat('notifications.poll')).toEqual({
      lastSuccessAt: 2_000,
      lastFailureAt: 1_000,
      consecutiveFailures: 0,
    });
  });
});
