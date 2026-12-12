import type { Meter } from '@opentelemetry/api';
import { ObservabilityMetrics } from '../observability/metrics';
import { HealthService } from './health.service';

const meter = {
  createCounter: () => ({ add: jest.fn() }),
  createHistogram: () => ({ record: jest.fn() }),
} as unknown as Meter;

const START = Date.parse('2026-12-05T12:00:00Z');

const pendingQueue = (nextRunAt: Date) => ({
  getStatusSummary: jest.fn().mockResolvedValue({ pending: 2, sent: 1 }),
  getOperationalHealth: jest.fn().mockResolvedValue({
    retrying: 2,
    staleProcessing: 0,
    attemptFailuresLast24Hours: 4,
    deadLettersLast24Hours: 0,
    unconfirmedLast24Hours: 0,
    oldestPending: { id: 'job', nextRunAt },
    lastFailure: null,
  }),
});

describe('HealthService scheduled notification retries', () => {
  let metrics: ObservabilityMetrics;
  let prisma: { $queryRaw: jest.Mock };

  beforeEach(() => {
    metrics = new ObservabilityMetrics(meter, () => START);
    prisma = { $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]) };
  });

  const service = (queue: ReturnType<typeof pendingQueue>) =>
    new HealthService(prisma as never, queue as never, metrics);

  it('does not treat a pending job scheduled in the future as overdue', async () => {
    const queue = pendingQueue(new Date(START + 10 * 60_000));

    await expect(service(queue).readiness(START)).resolves.toMatchObject({
      status: 'ok',
      notificationQueue: {
        status: 'ok',
        retrying: 2,
        oldestDueAgeSeconds: 0,
      },
    });
  });
});
