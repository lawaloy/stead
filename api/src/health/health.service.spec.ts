import type { Meter } from '@opentelemetry/api';
import { ObservabilityMetrics } from '../observability/metrics';
import { HealthService } from './health.service';

const meter = {
  createCounter: () => ({ add: jest.fn() }),
  createHistogram: () => ({ record: jest.fn() }),
} as unknown as Meter;

const START = Date.parse('2026-12-05T12:00:00Z');

const healthyQueue = () => ({
  getStatusSummary: jest.fn().mockResolvedValue({ pending: 2, sent: 9 }),
  getOperationalHealth: jest.fn().mockResolvedValue({
    retrying: 1,
    staleProcessing: 0,
    attemptFailuresLast24Hours: 3,
    deadLettersLast24Hours: 0,
    unconfirmedLast24Hours: 2,
    oldestPending: { id: 'job', nextRunAt: new Date(START - 10_000) },
    lastFailure: { id: 'job', lastError: 'secret provider text' },
  }),
});

describe('HealthService', () => {
  let clock: number;
  let metrics: ObservabilityMetrics;
  let prisma: { $queryRaw: jest.Mock };

  beforeEach(() => {
    clock = START;
    metrics = new ObservabilityMetrics(meter, () => clock);
    prisma = { $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]) };
  });

  const service = (queue = healthyQueue()) =>
    new HealthService(prisma as never, queue as never, metrics);

  it('reports ok with counts and ages but no identifiers or error text', async () => {
    metrics.recordNotificationPoll({ outcome: 'empty', durationMs: 1 });
    metrics.recordSchedulerRun({ outcome: 'success', durationMs: 1 });

    const report = await service().readiness(START + 1_000);

    expect(report.status).toBe('ok');
    expect(report.database.status).toBe('ok');
    expect(report.notificationQueue).toEqual({
      status: 'ok',
      pending: 2,
      retrying: 1,
      staleProcessing: 0,
      oldestDueAgeSeconds: 11,
      attemptFailuresLast24Hours: 3,
      deadLettersLast24Hours: 0,
      // Reported for alerting; unconfirmed sends do not degrade readiness.
      unconfirmedLast24Hours: 2,
    });
    expect(report.backgroundTasks['notifications.poll']).toEqual({
      status: 'ok',
      secondsSinceSuccess: 1,
      consecutiveFailures: 0,
    });
    // Retention has not run yet but is still inside its startup window.
    expect(report.backgroundTasks['data.retention']).toEqual({
      status: 'ok',
      secondsSinceSuccess: null,
      consecutiveFailures: 0,
    });
    expect(JSON.stringify(report)).not.toMatch(/job|secret/);
  });

  it('returns unavailable when the database check fails', async () => {
    prisma.$queryRaw.mockRejectedValue(new Error('connection refused'));
    const queue = healthyQueue();
    queue.getStatusSummary.mockRejectedValue(new Error('down'));

    const report = await service(queue).readiness(START);

    expect(report.status).toBe('unavailable');
    expect(report.database).toEqual({ status: 'fail' });
    expect(report.notificationQueue).toEqual({ status: 'fail' });
  });

  it('times out a hung database query', async () => {
    jest.useFakeTimers({ doNotFake: ['queueMicrotask', 'nextTick'] });
    try {
      prisma.$queryRaw.mockReturnValue(new Promise(() => undefined));
      const pending = service().readiness(START);
      await jest.advanceTimersByTimeAsync(2_000);
      await expect(pending).resolves.toMatchObject({
        status: 'unavailable',
        database: { status: 'fail' },
      });
    } finally {
      jest.useRealTimers();
    }
  });

  it('degrades on a stuck queue or a background task that stopped succeeding', async () => {
    const queue = healthyQueue();
    queue.getOperationalHealth.mockResolvedValue({
      retrying: 0,
      staleProcessing: 1,
      attemptFailuresLast24Hours: 0,
      deadLettersLast24Hours: 2,
      oldestPending: { id: 'job', nextRunAt: new Date(START - 301_000) },
      lastFailure: null,
    });
    metrics.recordNotificationPoll({ outcome: 'empty', durationMs: 1 });
    clock = START + 61_000;
    metrics.recordNotificationPoll({ outcome: 'error', durationMs: 1 });

    const report = await service(queue).readiness(clock);

    expect(report.status).toBe('degraded');
    expect(report.notificationQueue).toMatchObject({
      status: 'degraded',
      staleProcessing: 1,
      oldestDueAgeSeconds: 362,
    });
    expect(report.backgroundTasks['notifications.poll']).toEqual({
      status: 'degraded',
      secondsSinceSuccess: 61,
      consecutiveFailures: 1,
    });
    // Startup was 61 s ago, inside the alert scheduler's five-minute window.
    expect(report.backgroundTasks['alerts.scheduler'].status).toBe('ok');
  });

  it('marks a task degraded when it never succeeds after its window', async () => {
    const report = await service().readiness(START + 5 * 60_000 + 1);
    expect(report.backgroundTasks['alerts.scheduler']).toEqual({
      status: 'degraded',
      secondsSinceSuccess: null,
      consecutiveFailures: 0,
    });
  });

  it('serves a cached report to rapid unauthenticated probes', async () => {
    const queue = healthyQueue();
    const health = service(queue);
    await health.readiness(START);
    await health.readiness(START + 4_000);
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    await health.readiness(START + 5_000);
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
    expect(queue.getOperationalHealth).toHaveBeenCalledTimes(2);
  });
});
