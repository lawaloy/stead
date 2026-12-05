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
import {
  DATA_RETENTION_BATCH_SIZE,
  DataRetentionService,
} from './data-retention.service';

export const DATA_RETENTION_FIRST_RUN_DELAY_MS = 5 * 60 * 1000;
export const DATA_RETENTION_INTERVAL_MS = 60 * 60 * 1000;

@Injectable()
export class DataRetentionScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DataRetentionScheduler.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly retention: DataRetentionService,
    @Inject(OBSERVABILITY_METRICS)
    private readonly metrics: ObservabilityMetrics,
    @Inject(ERROR_REPORTER)
    private readonly errors: ErrorReporter,
  ) {}

  onModuleInit() {
    this.timer = setTimeout(() => {
      void this.tick();
      this.timer = setInterval(
        () => void this.tick(),
        DATA_RETENTION_INTERVAL_MS,
      );
      this.timer.unref();
    }, DATA_RETENTION_FIRST_RUN_DELAY_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) {
      clearTimeout(this.timer);
      clearInterval(this.timer);
    }
    this.timer = null;
  }

  private async tick() {
    const operationName = 'data.retention.purge';
    return runWithOperation(
      createOperationId(operationName),
      operationName,
      async () => {
        if (this.running) {
          this.metrics.recordRetentionRun({
            outcome: 'skipped',
            durationMs: 0,
          });
          return;
        }
        const started = performance.now();
        let outcome: 'success' | 'error' = 'error';
        this.running = true;
        try {
          // Drain full batches so a backlog clears within one tick.
          for (;;) {
            const result = await this.retention.purgeExpired();
            this.logger.log('Data retention purge completed', {
              retentionDays: this.retention.retentionDays,
              ...result,
            });
            if (
              result.skipped ||
              result.abandonedSignups < DATA_RETENTION_BATCH_SIZE
            ) {
              break;
            }
          }
          outcome = 'success';
        } catch (error: unknown) {
          this.logger.error('Data retention purge failed', {
            errorName: error instanceof Error ? error.name : 'UnknownError',
          });
          void this.errors.capture(error, {
            operation: operationName,
            background: true,
          });
        } finally {
          this.metrics.recordRetentionRun({
            outcome,
            durationMs: performance.now() - started,
          });
          this.running = false;
        }
      },
    );
  }
}
