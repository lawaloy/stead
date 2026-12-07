import { Inject, Injectable } from '@nestjs/common';
import { performance } from 'node:perf_hooks';
import {
  OBSERVABILITY_METRICS,
  type BackgroundTask,
  type ObservabilityMetrics,
} from '../observability/metrics';
import { NotificationQueueService } from '../notifications/notification-queue.service';
import { PrismaService } from '../prisma/prisma.service';

/** A task is stale when it has not succeeded within this window. */
export const BACKGROUND_TASK_MAX_SILENCE_MS: Record<BackgroundTask, number> = {
  // Polls every 300 ms.
  'notifications.poll': 60_000,
  // Evaluates every minute.
  'alerts.scheduler': 5 * 60_000,
  // First run 5 minutes after startup, then hourly.
  'data.retention': 3 * 60 * 60_000,
};
/** Due notifications waiting longer than this mean delivery is stuck. */
export const OLDEST_DUE_JOB_DEGRADED_SECONDS = 300;
const DATABASE_TIMEOUT_MS = 2_000;
/** Probes are unauthenticated; reuse a recent report instead of querying. */
const REPORT_CACHE_MS = 5_000;

type CheckStatus = 'ok' | 'degraded' | 'fail';

export type ReadinessReport = {
  status: 'ok' | 'degraded' | 'unavailable';
  checkedAt: string;
  database: { status: CheckStatus; latencyMs?: number };
  notificationQueue: {
    status: CheckStatus;
    pending?: number;
    retrying?: number;
    staleProcessing?: number;
    oldestDueAgeSeconds?: number;
    attemptFailuresLast24Hours?: number;
    deadLettersLast24Hours?: number;
    /** Provider accepted without a message ID; delivery unknown. */
    unconfirmedLast24Hours?: number;
  };
  backgroundTasks: Record<
    BackgroundTask,
    {
      status: CheckStatus;
      secondsSinceSuccess: number | null;
      consecutiveFailures: number;
    }
  >;
};

const seconds = (ms: number) => Math.max(0, Math.round(ms / 1_000));

const withTimeout = <T>(promise: Promise<T>, ms: number) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('Health check timed out')),
      ms,
    );
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(
          error instanceof Error ? error : new Error('Health check failed'),
        );
      },
    );
  });

/**
 * Vendor-neutral readiness signals for uptime monitors and alerting. Reports
 * counts, ages, and statuses only: never identifiers, payloads, or errors.
 */
@Injectable()
export class HealthService {
  private cached: { at: number; report: ReadinessReport } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: NotificationQueueService,
    @Inject(OBSERVABILITY_METRICS)
    private readonly metrics: ObservabilityMetrics,
  ) {}

  async readiness(now = Date.now()): Promise<ReadinessReport> {
    if (this.cached && now - this.cached.at < REPORT_CACHE_MS)
      return this.cached.report;
    const [database, notificationQueue] = await Promise.all([
      this.checkDatabase(),
      this.checkQueue(now),
    ]);
    const backgroundTasks = this.checkBackgroundTasks(now);
    const degraded =
      notificationQueue.status !== 'ok' ||
      Object.values(backgroundTasks).some((task) => task.status !== 'ok');
    const report: ReadinessReport = {
      status:
        database.status !== 'ok' ? 'unavailable' : degraded ? 'degraded' : 'ok',
      checkedAt: new Date(now).toISOString(),
      database,
      notificationQueue,
      backgroundTasks,
    };
    this.cached = { at: now, report };
    return report;
  }

  private async checkDatabase(): Promise<ReadinessReport['database']> {
    const started = performance.now();
    try {
      await withTimeout(this.prisma.$queryRaw`SELECT 1`, DATABASE_TIMEOUT_MS);
      return {
        status: 'ok',
        latencyMs: Math.round(performance.now() - started),
      };
    } catch {
      return { status: 'fail' };
    }
  }

  private async checkQueue(
    now: number,
  ): Promise<ReadinessReport['notificationQueue']> {
    try {
      const [summary, health] = await withTimeout(
        Promise.all([
          this.queue.getStatusSummary(),
          this.queue.getOperationalHealth(),
        ]),
        DATABASE_TIMEOUT_MS,
      );
      // Jobs scheduled for a later retry are not late until they come due.
      const oldestDueAgeSeconds = health.oldestPending
        ? seconds(now - health.oldestPending.nextRunAt.getTime())
        : 0;
      return {
        status:
          health.staleProcessing > 0 ||
          oldestDueAgeSeconds > OLDEST_DUE_JOB_DEGRADED_SECONDS
            ? 'degraded'
            : 'ok',
        pending: summary.pending ?? 0,
        retrying: health.retrying,
        staleProcessing: health.staleProcessing,
        oldestDueAgeSeconds,
        attemptFailuresLast24Hours: health.attemptFailuresLast24Hours,
        deadLettersLast24Hours: health.deadLettersLast24Hours,
        unconfirmedLast24Hours: health.unconfirmedLast24Hours,
      };
    } catch {
      return { status: 'fail' };
    }
  }

  private checkBackgroundTasks(now: number) {
    const tasks = Object.keys(
      BACKGROUND_TASK_MAX_SILENCE_MS,
    ) as BackgroundTask[];
    return Object.fromEntries(
      tasks.map((task) => {
        const beat = this.metrics.heartbeat(task);
        // Before the first success, measure silence from process start.
        const silentFor = now - (beat.lastSuccessAt ?? this.metrics.startedAt);
        return [
          task,
          {
            status:
              silentFor > BACKGROUND_TASK_MAX_SILENCE_MS[task]
                ? 'degraded'
                : 'ok',
            secondsSinceSuccess:
              beat.lastSuccessAt === null
                ? null
                : seconds(now - beat.lastSuccessAt),
            consecutiveFailures: beat.consecutiveFailures,
          },
        ];
      }),
    ) as ReadinessReport['backgroundTasks'];
  }
}
