import type { Meter } from '@opentelemetry/api';
import { ObservabilityMetrics } from '../observability/metrics';
import { HealthService } from './health.service';

const meter = {
  createCounter: () => ({ add: jest.fn() }),
  createHistogram: () => ({ record: jest.fn() }),
} as unknown as Meter;

const START = Date.parse('2026-12-05T12:00:00Z');

const queueWith = (staleProcessing: number, nextRunAt: Date) => ({
  getStatusSummary: jest.fn().mockResolvedValue({ pending: 1, sent: 0 }),
  getOperationalHealth: jest.fn().mockResolvedValue({
    retrying: 0,
    staleProcessing,
    attemptFailuresLast24Hours: 0,
    deadLettersLast24Hours: 0,
    unconfirmedLast24Hours: 0,
    oldestPending: { id: 'job', nextRunAt },
    lastFailure: null,
  }),
});

describe('HealthService stale processing jobs', () => {
  let metrics: ObservabilityMetrics;
  let prisma: { $queryRaw: jest.Mock };

  beforeEach(() => {
    metrics = new ObservabilityMetrics(meter, () => START);
    prisma = { $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]) };
  });

  const service = (queue: ReturnType<typeof queueWith>) =>
    new HealthService(prisma as never, queue as never, metrics);

  it('degrades when a processing job is stale even if the next due job is not overdue', async () => {
    const queue = queueWith(1, new Date(START));

    await expect(service(queue).readiness(START)).resolves.toMatchObject({
      status: 'degraded',
      notificationQueue: {
        status: 'degraded',
        staleProcessing: 1,
        oldestDueAgeSeconds: 0,
      },
    });
  });
});
