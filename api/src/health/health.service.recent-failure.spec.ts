import type { Meter } from '@opentelemetry/api';
import { ObservabilityMetrics } from '../observability/metrics';
import { HealthService } from './health.service';

const meter = {
  createCounter: () => ({ add: jest.fn() }),
  createHistogram: () => ({ record: jest.fn() }),
} as unknown as Meter;

const START = Date.parse('2026-12-05T12:00:00Z');

const healthyQueue = () => ({
  getStatusSummary: jest.fn().mockResolvedValue({ pending: 0, sent: 1 }),
  getOperationalHealth: jest.fn().mockResolvedValue({
    retrying: 0,
    staleProcessing: 0,
    attemptFailuresLast24Hours: 0,
    deadLettersLast24Hours: 0,
    unconfirmedLast24Hours: 0,
    oldestPending: null,
    lastFailure: null,
  }),
});

describe('HealthService recent background failures within the silence window', () => {
  let clock: number;
  let metrics: ObservabilityMetrics;
  let prisma: { $queryRaw: jest.Mock };

  beforeEach(() => {
    clock = START;
    metrics = new ObservabilityMetrics(meter, () => clock);
    prisma = { $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]) };
  });

  it('keeps tasks ok after a failure if the last success is still inside the window', async () => {
    metrics.recordNotificationPoll({ outcome: 'empty', durationMs: 1 });
    metrics.recordSchedulerRun({ outcome: 'success', durationMs: 1 });
    metrics.recordRetentionRun({ outcome: 'success', durationMs: 1 });

    clock = START + 1_000;
    metrics.recordNotificationPoll({ outcome: 'error', durationMs: 1 });
    metrics.recordSchedulerRun({ outcome: 'error', durationMs: 1 });
    metrics.recordRetentionRun({ outcome: 'error', durationMs: 1 });

    const report = await new HealthService(
      prisma as never,
      healthyQueue() as never,
      metrics,
    ).readiness(clock);

    expect(report.status).toBe('ok');
    expect(report.backgroundTasks).toEqual({
      'notifications.poll': {
        status: 'ok',
        secondsSinceSuccess: 1,
        consecutiveFailures: 1,
      },
      'alerts.scheduler': {
        status: 'ok',
        secondsSinceSuccess: 1,
        consecutiveFailures: 1,
      },
      'data.retention': {
        status: 'ok',
        secondsSinceSuccess: 1,
        consecutiveFailures: 1,
      },
    });
  });
});
