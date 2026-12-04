import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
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

  constructor(private readonly retention: DataRetentionService) {}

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
        if (this.running) return;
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
        } catch (error: unknown) {
          this.logger.error('Data retention purge failed', {
            errorName: error instanceof Error ? error.name : 'UnknownError',
          });
        } finally {
          this.running = false;
        }
      },
    );
  }
}
