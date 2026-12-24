import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { performance } from 'node:perf_hooks';
import { SmsService } from '../sms/sms.service';
import { NotificationQueueService } from './notification-queue.service';
import { NotificationJob } from './notification.types';
import {
  ERROR_REPORTER,
  type ErrorReporter,
} from '../observability/error-reporter';
import {
  OBSERVABILITY_METRICS,
  type ObservabilityMetrics,
} from '../observability/metrics';
import {
  runWithCorrelationId,
  createOperationId,
  runWithOperation,
} from '../observability/request-context';

/** Providers whose 2xx answer must carry a message ID to count as sent. */
const LIVE_PROVIDERS = new Set(['twilio', 'termii']);

export class SmsDeliveryUnconfirmedError extends Error {
  constructor() {
    super('SMS provider accepted the message without a message ID');
    this.name = 'SmsDeliveryUnconfirmedError';
  }
}

@Injectable()
export class NotificationConsumerService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(NotificationConsumerService.name);
  private timer: NodeJS.Timeout | null = null;
  private isProcessing = false;

  constructor(
    private readonly queue: NotificationQueueService,
    private readonly sms: SmsService,
    @Inject(OBSERVABILITY_METRICS)
    private readonly metrics: ObservabilityMetrics,
    @Inject(ERROR_REPORTER)
    private readonly errors: ErrorReporter,
  ) {}

  async onModuleInit() {
    await this.queue.redactTerminalPayloads();
    this.timer = setInterval(() => {
      void this.tick();
    }, 300);
  }

  onModuleDestroy() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private async tick() {
    const operationName = 'notifications.poll';
    const operationId = createOperationId(operationName);
    return runWithOperation(operationId, operationName, async () => {
      if (this.isProcessing) {
        this.metrics.recordNotificationPoll({
          outcome: 'skipped',
          durationMs: 0,
        });
        return;
      }

      const started = performance.now();
      let outcome: 'empty' | 'processed' | 'error' = 'error';
      this.isProcessing = true;
      try {
        const job = await this.queue.claimReadyJob();
        if (!job) {
          outcome = 'empty';
          return;
        }
        await runWithCorrelationId(job.correlationId, () =>
          this.processClaimedJob(job),
        );
        outcome = 'processed';
      } catch (error: unknown) {
        this.logger.error('Notification poll failed', {
          errorName: error instanceof Error ? error.name : 'UnknownError',
        });
        void this.errors.capture(error, {
          operation: operationName,
          background: true,
        });
      } finally {
        this.metrics.recordNotificationPoll({
          outcome,
          durationMs: performance.now() - started,
        });
        this.isProcessing = false;
      }
    });
  }

  private async processClaimedJob(job: NotificationJob) {
    const started = performance.now();
    let provider = 'none';
    let outcome:
      'sent' | 'unconfirmed' | 'cancelled' | 'retry' | 'dead_letter' | 'error' =
      'error';
    try {
      if (!(await this.queue.canDeliver(job))) {
        outcome = 'cancelled';
        this.logger.log('Notification job cancelled during account deletion', {
          jobId: job.id,
          type: job.type,
        });
        return;
      }

      const result = await this.processJob(job);
      provider = result.provider ?? 'unknown';
      if (LIVE_PROVIDERS.has(provider) && !result.providerMessageId) {
        // Accepted but unconfirmed: never retried, since a retry could send a
        // duplicate OTP. Recorded and reported so a misbehaving provider shows.
        await this.queue.markUnconfirmed(job, { provider });
        outcome = 'unconfirmed';
        this.metrics.recordUnconfirmedDelivery({ provider, type: job.type });
        this.logger.warn('Notification job accepted but unconfirmed', {
          jobId: job.id,
          type: job.type,
          provider,
          attempt: job.attempts + 1,
        });
        void this.errors.capture(new SmsDeliveryUnconfirmedError(), {
          operation: 'notifications.job',
          background: true,
          jobType: job.type,
          provider,
          condition: 'sms_delivery_unconfirmed',
        });
        return;
      }
      await this.queue.markSucceeded(job, result);
      outcome = 'sent';
      this.logger.log('Notification job sent', {
        jobId: job.id,
        type: job.type,
        provider: result.provider ?? 'unknown',
        attempt: job.attempts + 1,
      });
    } catch (error: unknown) {
      await this.queue.markFailed(job, error);
      const terminal = job.attempts + 1 >= job.maxAttempts;
      outcome = terminal ? 'dead_letter' : 'retry';
      this.logger.warn('Notification job failed', {
        jobId: job.id,
        type: job.type,
        attempt: job.attempts + 1,
        terminal,
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      // Retries are expected; only a dead-lettered job needs attention.
      if (terminal)
        void this.errors.capture(error, {
          operation: 'notifications.job',
          background: true,
          jobType: job.type,
          terminal: true,
        });
    } finally {
      this.metrics.recordNotificationJob({
        type: job.type,
        provider,
        outcome,
        durationMs: performance.now() - started,
      });
    }
  }

  private async processJob(job: NotificationJob) {
    switch (job.type) {
      case 'otp.requested': {
        if ('redacted' in job.payload) {
          throw new Error('OTP notification payload has been redacted');
        }
        const result = await this.sms.sendOtp(
          job.payload.phone,
          job.payload.otp,
        );
        return {
          provider: result.provider,
          providerMessageId: this.extractProviderMessageId(result.response),
        };
      }
      case 'weekly.summary':
      case 'risk.alert':
      case 'risk.recovery':
      case 'forecast.shortfall':
      case 'forecast.recovery': {
        if ('redacted' in job.payload) {
          throw new Error('Readiness notification payload has been redacted');
        }
        const result = await this.sms.sendMessage(
          job.payload.phone,
          job.payload.body,
        );
        return {
          provider: result.provider,
          providerMessageId: this.extractProviderMessageId(result.response),
        };
      }
      default:
        throw new Error('Unsupported notification job type');
    }
  }

  private extractProviderMessageId(response: unknown): string | null {
    if (!response || typeof response !== 'object') return null;
    const body = response as Record<string, unknown>;
    if (typeof body.sid === 'string') return body.sid;
    if (typeof body.message_id === 'string') return body.message_id;
    return null;
  }
}
