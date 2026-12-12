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

describe('HealthService cached readiness payload', () => {
  let metrics: ObservabilityMetrics;
  let prisma: { $queryRaw: jest.Mock };

  beforeEach(() => {
    metrics = new ObservabilityMetrics(meter, () => START);
    prisma = { $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]) };
  });

  it('reuses the cached ok report while the database is down, then refreshes after the TTL', async () => {
    const queue = healthyQueue();
    const health = new HealthService(prisma as never, queue as never, metrics);

    const first = await health.readiness(START);
    expect(first.status).toBe('ok');
    expect(first.checkedAt).toBe(new Date(START).toISOString());

    prisma.$queryRaw.mockRejectedValue(new Error('connection refused'));
    queue.getStatusSummary.mockRejectedValue(new Error('down'));

    const cached = await health.readiness(START + 4_000);
    expect(cached).toBe(first);
    expect(cached.status).toBe('ok');
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);

    await expect(health.readiness(START + 5_000)).resolves.toMatchObject({
      status: 'unavailable',
      database: { status: 'fail' },
      notificationQueue: { status: 'fail' },
    });
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
  });
});
