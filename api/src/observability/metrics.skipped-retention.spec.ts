import type { Meter } from '@opentelemetry/api';
import { ObservabilityMetrics } from './metrics';

describe('ObservabilityMetrics skipped retention heartbeats', () => {
  let meter: Meter;

  beforeEach(() => {
    meter = {
      createCounter: jest.fn(() => ({ add: jest.fn() })),
      createHistogram: jest.fn(() => ({ record: jest.fn() })),
    } as unknown as Meter;
  });

  it('does not treat an overlapping skipped retention run as a heartbeat', () => {
    let clock = 1_000;
    const metrics = new ObservabilityMetrics(meter, () => clock);

    metrics.recordRetentionRun({ outcome: 'success', durationMs: 5 });
    const retention = metrics.heartbeat('data.retention');

    clock = 2_000;
    metrics.recordRetentionRun({ outcome: 'skipped', durationMs: 0 });

    expect(metrics.heartbeat('data.retention')).toEqual(retention);
    expect(retention.lastSuccessAt).toBe(1_000);
  });
});
