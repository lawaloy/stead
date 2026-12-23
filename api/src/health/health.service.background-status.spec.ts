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

describe('HealthService overall status when only a background task is stale', () => {
  let metrics: ObservabilityMetrics;
  let prisma: { $queryRaw: jest.Mock };

  beforeEach(() => {
    metrics = new ObservabilityMetrics(meter, () => START);
    prisma = { $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]) };
  });

  const service = () =>
    new HealthService(prisma as never, healthyQueue() as never, metrics);

  it('is degraded, not ok or unavailable, when only the poller is past its window', async () => {
    // Distinct from the poll-silence spec, which only asserts the task field,
    // and from the combined queue+poll degrade test. Alerts keyed on overall
    // status would miss a stuck poller if this stayed ok.
    const windowMs = BACKGROUND_TASK_MAX_SILENCE_MS['notifications.poll'];

    await expect(service().readiness(START + windowMs)).resolves.toMatchObject({
      status: 'ok',
      database: { status: 'ok' },
      notificationQueue: { status: 'ok' },
      backgroundTasks: {
        'notifications.poll': { status: 'ok' },
        'alerts.scheduler': { status: 'ok' },
      },
    });

    await expect(
      service().readiness(START + windowMs + 1),
    ).resolves.toMatchObject({
      status: 'degraded',
      database: { status: 'ok' },
      notificationQueue: { status: 'ok' },
      backgroundTasks: {
        'notifications.poll': { status: 'degraded' },
        'alerts.scheduler': { status: 'ok' },
      },
    });
  });
});
