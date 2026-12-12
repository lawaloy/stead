import type { Meter } from '@opentelemetry/api';
import { ObservabilityMetrics } from './metrics';

describe('ObservabilityMetrics skipped heartbeats', () => {
  let meter: Meter;

  beforeEach(() => {
    meter = {
      createCounter: jest.fn(() => ({ add: jest.fn() })),
      createHistogram: jest.fn(() => ({ record: jest.fn() })),
    } as unknown as Meter;
  });

  it('does not treat overlapping skipped polls or scheduler runs as heartbeats', () => {
    let clock = 1_000;
    const metrics = new ObservabilityMetrics(meter, () => clock);

    metrics.recordNotificationPoll({ outcome: 'processed', durationMs: 5 });
    metrics.recordSchedulerRun({ outcome: 'success', durationMs: 5 });
    const poll = metrics.heartbeat('notifications.poll');
    const scheduler = metrics.heartbeat('alerts.scheduler');

    clock = 2_000;
    metrics.recordNotificationPoll({ outcome: 'skipped', durationMs: 0 });
    metrics.recordSchedulerRun({ outcome: 'skipped', durationMs: 0 });

    expect(metrics.heartbeat('notifications.poll')).toEqual(poll);
    expect(metrics.heartbeat('alerts.scheduler')).toEqual(scheduler);
    expect(poll.lastSuccessAt).toBe(1_000);
    expect(scheduler.lastSuccessAt).toBe(1_000);
  });
});
