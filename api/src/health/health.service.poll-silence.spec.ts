import type { Meter } from '@opentelemetry/api';
import { ObservabilityMetrics } from '../observability/metrics';
import {
  BACKGROUND_TASK_MAX_SILENCE_MS,
  HealthService,
} from './health.service';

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

describe('HealthService notifications.poll silence window', () => {
  let metrics: ObservabilityMetrics;
  let prisma: { $queryRaw: jest.Mock };

  beforeEach(() => {
    metrics = new ObservabilityMetrics(meter, () => START);
    prisma = { $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]) };
  });

  const service = (queue = healthyQueue()) =>
    new HealthService(prisma as never, queue as never, metrics);

  it('degrades notifications.poll after its silence window, not at the boundary', async () => {
    const windowMs = BACKGROUND_TASK_MAX_SILENCE_MS['notifications.poll'];

    await expect(service().readiness(START + windowMs)).resolves.toMatchObject({
      backgroundTasks: {
        'notifications.poll': {
          status: 'ok',
          secondsSinceSuccess: null,
          consecutiveFailures: 0,
        },
      },
    });

    await expect(
      service().readiness(START + windowMs + 1),
    ).resolves.toMatchObject({
      backgroundTasks: {
        'notifications.poll': {
          status: 'degraded',
          secondsSinceSuccess: null,
          consecutiveFailures: 0,
        },
      },
    });
  });
});
