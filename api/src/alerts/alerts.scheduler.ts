import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { performance } from 'node:perf_hooks';
import {
  ERROR_REPORTER,
  type ErrorReporter,
} from '../observability/error-reporter';
import {
  OBSERVABILITY_METRICS,
  type ObservabilityMetrics,
} from '../observability/metrics';
import {
  createOperationId,
  runWithOperation,
} from '../observability/request-context';
import { PrismaService } from '../prisma/prisma.service';
import { AlertsService } from './alerts.service';

@Injectable()
export class AlertsScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AlertsScheduler.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly alerts: AlertsService,
    @Inject(OBSERVABILITY_METRICS)
    private readonly metrics: ObservabilityMetrics,
    @Inject(ERROR_REPORTER)
    private readonly errors: ErrorReporter,
  ) {}

  onModuleInit() {
    void this.tick();
    this.timer = setInterval(() => void this.tick(), 60_000);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async run(now = new Date()) {
    const preferences = await this.prisma.alertPreference.findMany({
      where: {
        OR: [{ weeklySummaryEnabled: true }, { riskAlertsEnabled: true }],
      },
      select: { userId: true },
    });
    let firstError: unknown;
    for (const preference of preferences) {
      try {
        await this.alerts.evaluateUser(preference.userId, now);
      } catch (error: unknown) {
        if (firstError === undefined) {
          firstError = error;
        } else {
          void this.errors.capture(error, {
            operation: 'alerts.scheduler.evaluate',
            background: true,
          });
        }
      }
    }
    if (firstError instanceof Error) throw firstError;
    if (firstError !== undefined) {
      void this.errors.capture(firstError, {
        operation: 'alerts.scheduler.evaluate',
        background: true,
      });
      throw new Error('Readiness alert evaluation failed');
    }
    return preferences.length;
  }

  private async tick() {
    const operationName = 'alerts.scheduler.evaluate';
    const operationId = createOperationId(operationName);
    return runWithOperation(operationId, operationName, async () => {
      if (this.running) {
        this.metrics.recordSchedulerRun({
          outcome: 'skipped',
          durationMs: 0,
        });
        return;
      }

      const started = performance.now();
      let outcome: 'success' | 'error' = 'error';
      this.running = true;
      try {
        const evaluatedUsers = await this.run();
        outcome = 'success';
        this.logger.log('Readiness alert evaluation completed', {
          evaluatedUsers,
          durationMs: performance.now() - started,
        });
      } catch (error: unknown) {
        this.logger.error('Readiness alert evaluation failed', {
          errorName: error instanceof Error ? error.name : 'UnknownError',
        });
        void this.errors.capture(error, {
          operation: operationName,
          background: true,
        });
      } finally {
        this.metrics.recordSchedulerRun({
          outcome,
          durationMs: performance.now() - started,
        });
        this.running = false;
      }
    });
  }
}
