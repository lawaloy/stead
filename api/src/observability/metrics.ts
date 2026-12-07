import type { Attributes, Counter, Histogram, Meter } from '@opentelemetry/api';

export const OBSERVABILITY_METRICS = Symbol('OBSERVABILITY_METRICS');

type DurationMetric = {
  count: Counter;
  duration: Histogram;
};

export type BackgroundTask =
  'alerts.scheduler' | 'notifications.poll' | 'data.retention';

export type Heartbeat = {
  lastSuccessAt: number | null;
  lastFailureAt: number | null;
  consecutiveFailures: number;
};

const seconds = (durationMs: number) =>
  Number.isFinite(durationMs) && durationMs > 0 ? durationMs / 1_000 : 0;

export class ObservabilityMetrics {
  private readonly httpRequests: DurationMetric;
  private readonly notificationPolls: DurationMetric;
  private readonly notificationJobs: DurationMetric;
  private readonly schedulerRuns: DurationMetric;
  private readonly providerRequests: DurationMetric;
  private readonly retentionRuns: DurationMetric;
  private readonly unconfirmedDeliveries: Counter;
  /** Process start, used as the baseline before a task first succeeds. */
  readonly startedAt: number;
  private readonly beats = new Map<BackgroundTask, Heartbeat>();

  constructor(
    meter: Meter,
    private readonly now: () => number = Date.now,
  ) {
    this.startedAt = now();
    this.httpRequests = this.createDurationMetric(
      meter,
      'stead.http.server.request',
      'Inbound HTTP requests handled by the API',
    );
    this.notificationPolls = this.createDurationMetric(
      meter,
      'stead.notification.poll',
      'Notification queue poll cycles',
    );
    this.notificationJobs = this.createDurationMetric(
      meter,
      'stead.notification.job',
      'Claimed notification jobs processed by the consumer',
    );
    this.schedulerRuns = this.createDurationMetric(
      meter,
      'stead.alert.scheduler.run',
      'Readiness alert scheduler evaluations',
    );
    this.providerRequests = this.createDurationMetric(
      meter,
      'stead.sms.provider.request',
      'SMS provider delivery attempts',
    );
    this.retentionRuns = this.createDurationMetric(
      meter,
      'stead.retention.purge',
      'Data retention purge runs',
    );
    this.unconfirmedDeliveries = meter.createCounter(
      'stead.sms.provider.unconfirmed.count',
      {
        description:
          'SMS provider 2xx responses without a usable message ID (accepted, delivery unknown, not retried)',
        unit: '{message}',
      },
    );
  }

  /** Latest in-process outcome of each background task, for readiness. */
  heartbeat(task: BackgroundTask): Heartbeat {
    return (
      this.beats.get(task) ?? {
        lastSuccessAt: null,
        lastFailureAt: null,
        consecutiveFailures: 0,
      }
    );
  }

  recordHttpRequest(input: {
    method: string;
    route: string;
    statusCode: number;
    durationMs: number;
  }) {
    this.record(this.httpRequests, input.durationMs, {
      'http.request.method': input.method,
      'http.route': input.route,
      'http.response.status_code': input.statusCode,
      'stead.outcome': input.statusCode >= 500 ? 'error' : 'success',
    });
  }

  recordNotificationPoll(input: {
    outcome: 'empty' | 'processed' | 'error' | 'skipped';
    durationMs: number;
  }) {
    this.record(this.notificationPolls, input.durationMs, {
      'stead.outcome': input.outcome,
    });
    if (input.outcome !== 'skipped')
      this.beat('notifications.poll', input.outcome !== 'error');
  }

  recordNotificationJob(input: {
    type: string;
    provider: string;
    outcome:
      'sent' | 'unconfirmed' | 'cancelled' | 'retry' | 'dead_letter' | 'error';
    durationMs: number;
  }) {
    this.record(this.notificationJobs, input.durationMs, {
      'notification.type': input.type,
      'sms.provider': input.provider,
      'stead.outcome': input.outcome,
    });
  }

  recordSchedulerRun(input: {
    outcome: 'success' | 'error' | 'skipped';
    durationMs: number;
  }) {
    this.record(this.schedulerRuns, input.durationMs, {
      'stead.outcome': input.outcome,
    });
    if (input.outcome !== 'skipped')
      this.beat('alerts.scheduler', input.outcome === 'success');
  }

  recordRetentionRun(input: {
    outcome: 'success' | 'error' | 'skipped';
    durationMs: number;
  }) {
    this.record(this.retentionRuns, input.durationMs, {
      'stead.outcome': input.outcome,
    });
    if (input.outcome !== 'skipped')
      this.beat('data.retention', input.outcome === 'success');
  }

  recordProviderRequest(input: {
    provider: string;
    kind: 'otp' | 'notification';
    outcome: 'success' | 'error';
    durationMs: number;
  }) {
    this.record(this.providerRequests, input.durationMs, {
      'notification.kind': input.kind,
      'sms.provider': input.provider,
      'stead.outcome': input.outcome,
    });
  }

  recordUnconfirmedDelivery(input: { provider: string; type: string }) {
    this.unconfirmedDeliveries.add(1, {
      'notification.type': input.type,
      'sms.provider': input.provider,
    });
  }

  private createDurationMetric(
    meter: Meter,
    prefix: string,
    description: string,
  ): DurationMetric {
    return {
      count: meter.createCounter(`${prefix}.count`, {
        description,
        unit: '{operation}',
      }),
      duration: meter.createHistogram(`${prefix}.duration`, {
        description: `${description} duration`,
        unit: 's',
      }),
    };
  }

  private beat(task: BackgroundTask, succeeded: boolean) {
    const previous = this.heartbeat(task);
    const at = this.now();
    this.beats.set(
      task,
      succeeded
        ? { ...previous, lastSuccessAt: at, consecutiveFailures: 0 }
        : {
            ...previous,
            lastFailureAt: at,
            consecutiveFailures: previous.consecutiveFailures + 1,
          },
    );
  }

  private record(
    metric: DurationMetric,
    durationMs: number,
    attributes: Attributes,
  ) {
    metric.count.add(1, attributes);
    metric.duration.record(seconds(durationMs), attributes);
  }
}
