import type { Meter } from '@opentelemetry/api';
import { ObservabilityMetrics } from '../observability/metrics';
import { HealthService } from './health.service';

const meter = {
  createCounter: () => ({ add: jest.fn() }),
  createHistogram: () => ({ record: jest.fn() }),
} as unknown as Meter;

const START = Date.parse('2026-12-05T12:00:00Z');

describe('HealthService missing pending counts', () => {
  let metrics: ObservabilityMetrics;
  let prisma: { $queryRaw: jest.Mock };

  beforeEach(() => {
    metrics = new ObservabilityMetrics(meter, () => START);
    prisma = { $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]) };
  });

  it('reports pending 0 when groupBy omitted the pending status', async () => {
    const queue = {
      getStatusSummary: jest.fn().mockResolvedValue({ sent: 4 }),
      getOperationalHealth: jest.fn().mockResolvedValue({
        retrying: 0,
        staleProcessing: 0,
        attemptFailuresLast24Hours: 0,
        deadLettersLast24Hours: 0,
        unconfirmedLast24Hours: 0,
        oldestPending: null,
        lastFailure: null,
      }),
    };

    const report = await new HealthService(
      prisma as never,
      queue as never,
      metrics,
    ).readiness(START);

    expect(report.status).toBe('ok');
    expect(report.notificationQueue).toEqual(
      expect.objectContaining({
        status: 'ok',
        pending: 0,
      }),
    );
  });
});
