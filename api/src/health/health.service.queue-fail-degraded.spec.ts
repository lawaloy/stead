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

describe('HealthService queue failure vs database failure', () => {
  let metrics: ObservabilityMetrics;
  let prisma: { $queryRaw: jest.Mock };

  beforeEach(() => {
    metrics = new ObservabilityMetrics(meter, () => START);
    prisma = { $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]) };
  });

  const service = (queue = healthyQueue()) =>
    new HealthService(prisma as never, queue as never, metrics);

  it('stays degraded, not unavailable, when the queue check fails and the database is up', async () => {
    const queue = healthyQueue();
    queue.getStatusSummary.mockRejectedValue(new Error('queue query failed'));

    const report = await service(queue).readiness(START);

    expect(report.status).toBe('degraded');
    expect(report.database.status).toBe('ok');
    expect(report.notificationQueue).toEqual({ status: 'fail' });
    expect(JSON.stringify(report)).not.toMatch(/queue query failed/);
  });

  it('degrades a due job after 300 s and not at the 300 s boundary', async () => {
    const atBoundary = healthyQueue();
    atBoundary.getOperationalHealth.mockResolvedValue({
      retrying: 0,
      staleProcessing: 0,
      attemptFailuresLast24Hours: 0,
      deadLettersLast24Hours: 0,
      unconfirmedLast24Hours: 0,
      oldestPending: { id: 'job', nextRunAt: new Date(START - 300_000) },
      lastFailure: null,
    });
    await expect(service(atBoundary).readiness(START)).resolves.toMatchObject({
      status: 'ok',
      notificationQueue: { status: 'ok', oldestDueAgeSeconds: 300 },
    });

    const pastBoundary = healthyQueue();
    pastBoundary.getOperationalHealth.mockResolvedValue({
      retrying: 0,
      staleProcessing: 0,
      attemptFailuresLast24Hours: 0,
      deadLettersLast24Hours: 0,
      unconfirmedLast24Hours: 0,
      oldestPending: { id: 'job', nextRunAt: new Date(START - 301_000) },
      lastFailure: null,
    });
    await expect(service(pastBoundary).readiness(START)).resolves.toMatchObject(
      {
        status: 'degraded',
        notificationQueue: { status: 'degraded', oldestDueAgeSeconds: 301 },
      },
    );
  });
});
