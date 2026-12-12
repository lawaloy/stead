import { HealthController } from './health.controller';
import { HealthService, type ReadinessReport } from './health.service';

describe('HealthController', () => {
  const report = (status: ReadinessReport['status']): ReadinessReport => ({
    status,
    checkedAt: '2026-12-12T00:00:00.000Z',
    database: { status: status === 'unavailable' ? 'fail' : 'ok' },
    notificationQueue: {
      status: status === 'degraded' ? 'fail' : 'ok',
    },
    backgroundTasks: {
      'notifications.poll': {
        status: 'ok',
        secondsSinceSuccess: 1,
        consecutiveFailures: 0,
      },
      'alerts.scheduler': {
        status: 'ok',
        secondsSinceSuccess: 1,
        consecutiveFailures: 0,
      },
      'data.retention': {
        status: 'ok',
        secondsSinceSuccess: 1,
        consecutiveFailures: 0,
      },
    },
  });

  const controllerFor = (status: ReadinessReport['status']) => {
    const health = {
      readiness: jest.fn().mockResolvedValue(report(status)),
    };
    return {
      controller: new HealthController(health as unknown as HealthService),
      health,
    };
  };

  it('answers liveness without checking dependencies', () => {
    const { controller, health } = controllerFor('ok');
    expect(controller.live()).toEqual({ status: 'ok' });
    expect(health.readiness).not.toHaveBeenCalled();
  });

  it('returns 200 for ok and degraded, and 503 only when the database is unavailable', async () => {
    for (const status of ['ok', 'degraded'] as const) {
      const { controller } = controllerFor(status);
      const response = { status: jest.fn() };
      await expect(controller.ready(response as never)).resolves.toMatchObject({
        status,
      });
      expect(response.status).not.toHaveBeenCalled();
    }

    const { controller } = controllerFor('unavailable');
    const response = { status: jest.fn() };
    await expect(controller.ready(response as never)).resolves.toMatchObject({
      status: 'unavailable',
    });
    expect(response.status).toHaveBeenCalledTimes(1);
    expect(response.status).toHaveBeenCalledWith(503);
  });
});
