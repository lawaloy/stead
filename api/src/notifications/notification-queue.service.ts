import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  randomUUID,
} from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { getCorrelationId } from '../observability/request-context';
import {
  NotificationJob,
  OtpRequestedPayload,
  ReadinessAlertPayload,
} from './notification.types';
import type {
  LegacyOtpRequestInput,
  ReadinessAlertInput,
} from './notification-publisher';

const JOB_LOCK_TIMEOUT_MS = 5 * 60 * 1000;
const REDACTED_PAYLOAD_JSON = JSON.stringify({ redacted: true });
const REDACTED_PAYLOAD = {
  phone: '<redacted>',
  redacted: true,
} as const;

type EncryptedPayloadEnvelope = {
  v: 1;
  iv: string;
  authTag: string;
  ciphertext: string;
};

type StoredNotificationJob = {
  id: string;
  type: string;
  payloadJson: string;
  status:
    | 'pending'
    | 'processing'
    | 'sent'
    | 'unconfirmed'
    | 'failed'
    | 'dead_letter';
  attempts: number;
  maxAttempts: number;
  nextRunAt: Date;
  lockedAt: Date | null;
  sentAt: Date | null;
  failedAt: Date | null;
  lastError: string | null;
  provider: string | null;
  providerMessageId: string | null;
  correlationId: string;
  userId?: string | null;
  goalId?: string | null;
  dedupeKey?: string | null;
  createdAt: Date;
  updatedAt: Date;
};

@Injectable()
export class NotificationQueueService {
  private readonly logger = new Logger(NotificationQueueService.name);
  private readonly deletingAccountIds = new Set<string>();
  private readonly discoveringAccountPhones = new Set<string>();
  private readonly deletingNotificationIds = new Set<string>();
  private readonly deletingNotificationIdsByAccount = new Map<
    string,
    string[]
  >();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async enqueueOtpRequested(
    payload: OtpRequestedPayload,
    userId: string | undefined,
    otpCodeId: string,
    dedupeKey: string,
  ): Promise<string> {
    try {
      const job = await this.prisma.notificationJob.create({
        data: {
          type: 'otp.requested',
          payloadJson: this.encryptPayload(payload),
          userId,
          otpCodeId,
          dedupeKey,
          correlationId: this.correlationId(),
          status: 'pending',
          attempts: 0,
          maxAttempts: 3,
          nextRunAt: new Date(),
        },
      });

      return job.id;
    } catch (error: unknown) {
      if (
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        const existing = await this.prisma.notificationJob.findUnique({
          where: { dedupeKey },
          select: { id: true, type: true, otpCodeId: true },
        });
        if (
          existing?.type === 'otp.requested' &&
          existing.otpCodeId === otpCodeId
        ) {
          return existing.id;
        }
      }
      throw error;
    }
  }

  async isOtpRequestEnqueued(
    dedupeKey: string,
    otpCodeId: string,
  ): Promise<boolean> {
    const existing = await this.prisma.notificationJob.findUnique({
      where: { dedupeKey },
      select: { type: true, otpCodeId: true },
    });
    return (
      existing?.type === 'otp.requested' && existing.otpCodeId === otpCodeId
    );
  }

  async adoptLegacyOtpRequest(input: LegacyOtpRequestInput): Promise<boolean> {
    const legacyJob = await this.prisma.notificationJob.findFirst({
      where: {
        type: 'otp.requested',
        userId: input.userId,
        otpCodeId: null,
        dedupeKey: null,
        createdAt: {
          gte: input.requestedAt,
          lte: input.expiresAt,
        },
      },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    if (!legacyJob) return false;

    try {
      const adopted = await this.prisma.notificationJob.updateMany({
        where: {
          id: legacyJob.id,
          type: 'otp.requested',
          userId: input.userId,
          otpCodeId: null,
          dedupeKey: null,
        },
        data: {
          otpCodeId: input.otpCodeId,
          dedupeKey: input.dedupeKey,
          correlationId: this.correlationId(),
        },
      });
      if (adopted.count === 1) return true;
    } catch (error: unknown) {
      if (
        !error ||
        typeof error !== 'object' ||
        !('code' in error) ||
        error.code !== 'P2002'
      ) {
        throw error;
      }
    }

    return this.isOtpRequestEnqueued(input.dedupeKey, input.otpCodeId);
  }

  async enqueueReadinessAlert(input: ReadinessAlertInput): Promise<boolean> {
    try {
      await this.prisma.notificationJob.create({
        data: {
          type: input.type,
          payloadJson: this.encryptPayload(input.payload),
          userId: input.userId,
          goalId: input.goalId,
          dedupeKey: input.dedupeKey,
          status: 'pending',
          attempts: 0,
          maxAttempts: 3,
          nextRunAt: new Date(),
        },
      });
      return true;
    } catch (error: unknown) {
      if (
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        return false;
      }
      throw error;
    }
  }

  async beginAccountDeletion(userId: string, phone: string): Promise<string[]> {
    this.deletingAccountIds.add(userId);
    this.discoveringAccountPhones.add(phone);
    const candidates = await this.prisma.notificationJob
      .findMany({
        where: { OR: [{ userId }, { userId: null }] },
      })
      .catch((error: unknown) => {
        this.discoveringAccountPhones.delete(phone);
        throw error;
      });
    const ids = candidates.flatMap((job) => {
      if (job.userId === userId) return [job.id];
      try {
        const payload = this.decryptPayload(job.payloadJson);
        return payload.phone === phone ? [job.id] : [];
      } catch {
        return [];
      }
    });
    this.deletingNotificationIdsByAccount.set(userId, ids);
    ids.forEach((id) => this.deletingNotificationIds.add(id));
    this.discoveringAccountPhones.delete(phone);
    return ids;
  }

  async canDeliver(job: NotificationJob): Promise<boolean> {
    if (
      this.deletingNotificationIds.has(job.id) ||
      (job.userId && this.deletingAccountIds.has(job.userId)) ||
      this.discoveringAccountPhones.has(job.payload.phone)
    ) {
      return false;
    }

    const persistedJob = await this.prisma.notificationJob.findUnique({
      where: { id: job.id },
      select: { id: true },
    });
    return persistedJob !== null;
  }

  restoreForAccount(userId: string): void {
    this.clearAccountDeletionBlock(userId);
  }

  finalizeAccountDeletion(userId: string): void {
    const timer = setTimeout(
      () => this.clearAccountDeletionBlock(userId),
      JOB_LOCK_TIMEOUT_MS,
    );
    timer.unref();
  }

  private clearAccountDeletionBlock(userId: string): void {
    this.deletingAccountIds.delete(userId);
    const notificationIds =
      this.deletingNotificationIdsByAccount.get(userId) ?? [];
    notificationIds.forEach((id) => this.deletingNotificationIds.delete(id));
    this.deletingNotificationIdsByAccount.delete(userId);
  }

  async claimReadyJob(): Promise<NotificationJob | null> {
    const now = new Date();
    const staleLockBefore = new Date(now.getTime() - JOB_LOCK_TIMEOUT_MS);
    const readyWhere = {
      OR: [
        {
          status: 'pending' as const,
          nextRunAt: { lte: now },
        },
        {
          status: 'processing' as const,
          OR: [{ lockedAt: null }, { lockedAt: { lte: staleLockBefore } }],
        },
      ],
    };
    const candidate = await this.prisma.notificationJob.findFirst({
      where: readyWhere,
      orderBy: { createdAt: 'asc' },
    });

    if (!candidate) return null;

    const claimed = await this.prisma.notificationJob.updateMany({
      where: {
        id: candidate.id,
        ...readyWhere,
      },
      data: {
        status: 'processing',
        lockedAt: now,
      },
    });

    if (claimed.count === 0) return null;

    const locked = await this.prisma.notificationJob.findUniqueOrThrow({
      where: { id: candidate.id },
    });

    try {
      return this.mapJob(locked);
    } catch (error: unknown) {
      this.logger.warn('Notification job payload unreadable; marking failed', {
        jobId: locked.id,
      });
      await this.markFailed(this.mapUndecryptableJob(locked), error);
      return null;
    }
  }

  async markSucceeded(
    job: NotificationJob,
    input?: { provider?: string | null; providerMessageId?: string | null },
  ): Promise<void> {
    try {
      await this.prisma.notificationJob.update({
        where: { id: job.id },
        data: {
          payloadJson: REDACTED_PAYLOAD_JSON,
          status: 'sent',
          sentAt: new Date(),
          provider: input?.provider || undefined,
          providerMessageId: input?.providerMessageId || undefined,
          lastError: null,
          failedAt: null,
          lockedAt: null,
        },
      });
    } catch (error: unknown) {
      if (!this.isMissingRecord(error)) throw error;
    }
  }

  /**
   * The provider answered 2xx without a usable message ID: the SMS may or may
   * not have gone out. Terminal and never retried, because a retry could send
   * a duplicate OTP; recorded separately from `sent` so it stays visible.
   */
  async markUnconfirmed(
    job: NotificationJob,
    input: { provider: string },
  ): Promise<void> {
    try {
      await this.prisma.notificationJob.update({
        where: { id: job.id },
        data: {
          payloadJson: REDACTED_PAYLOAD_JSON,
          status: 'unconfirmed',
          sentAt: new Date(),
          provider: input.provider,
          providerMessageId: null,
          lastError: null,
          failedAt: null,
          lockedAt: null,
        },
      });
    } catch (error: unknown) {
      if (!this.isMissingRecord(error)) throw error;
    }
  }

  async markFailed(job: NotificationJob, error: unknown): Promise<void> {
    const attempts = job.attempts + 1;
    const terminal = attempts >= job.maxAttempts;
    const now = new Date();
    const errorMessage =
      error instanceof Error ? error.message : 'Unknown notification error';

    try {
      await this.prisma.notificationJob.update({
        where: { id: job.id },
        data: {
          payloadJson: terminal ? REDACTED_PAYLOAD_JSON : undefined,
          attempts,
          status: terminal ? 'dead_letter' : 'pending',
          nextRunAt: terminal
            ? job.nextRunAt
            : new Date(Date.now() + this.backoffMs(attempts)),
          failedAt: now,
          lastError: errorMessage,
          lockedAt: null,
          failureAttempts: {
            create: {
              attemptNumber: attempts,
              terminal,
              failedAt: now,
            },
          },
        },
      });
    } catch (updateError: unknown) {
      if (!this.isMissingRecord(updateError)) throw updateError;
    }
  }

  async getQueueDepth(): Promise<number> {
    return this.prisma.notificationJob.count({
      where: { status: { in: ['pending', 'processing'] } },
    });
  }

  async redactTerminalPayloads(): Promise<void> {
    await this.prisma.notificationJob.updateMany({
      where: {
        status: { in: ['sent', 'unconfirmed', 'dead_letter'] },
        NOT: { payloadJson: REDACTED_PAYLOAD_JSON },
      },
      data: { payloadJson: REDACTED_PAYLOAD_JSON },
    });
  }

  async getDeadLetterDepth(): Promise<number> {
    return this.prisma.notificationJob.count({
      where: { status: 'dead_letter' },
    });
  }

  async getStatusSummary(): Promise<Record<string, number>> {
    const grouped = await this.prisma.notificationJob.groupBy({
      by: ['status'],
      _count: { _all: true },
    });

    return grouped.reduce<Record<string, number>>((summary, row) => {
      summary[row.status] = row._count._all;
      return summary;
    }, {});
  }

  async getOperationalHealth(now = new Date()) {
    const last24Hours = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const staleLockBefore = new Date(now.getTime() - JOB_LOCK_TIMEOUT_MS);
    const [
      retrying,
      staleProcessing,
      attemptFailuresLast24Hours,
      deadLettersLast24Hours,
      oldestPending,
      lastFailureAttempt,
      unconfirmedLast24Hours,
    ] = await Promise.all([
      this.prisma.notificationJob.count({
        where: { status: 'pending', attempts: { gt: 0 } },
      }),
      this.prisma.notificationJob.count({
        where: {
          status: 'processing',
          OR: [{ lockedAt: null }, { lockedAt: { lte: staleLockBefore } }],
        },
      }),
      this.prisma.notificationFailureAttempt.count({
        where: { failedAt: { gte: last24Hours } },
      }),
      this.prisma.notificationJob.count({
        where: {
          status: 'dead_letter',
          failedAt: { gte: last24Hours },
        },
      }),
      this.prisma.notificationJob.findFirst({
        where: { status: 'pending' },
        orderBy: { nextRunAt: 'asc' },
        select: { id: true, nextRunAt: true, attempts: true },
      }),
      this.prisma.notificationFailureAttempt.findFirst({
        orderBy: { failedAt: 'desc' },
        select: {
          notificationJobId: true,
          failedAt: true,
          notificationJob: { select: { status: true, lastError: true } },
        },
      }),
      this.prisma.notificationJob.count({
        where: { status: 'unconfirmed', sentAt: { gte: last24Hours } },
      }),
    ]);

    return {
      generatedAt: now,
      retrying,
      staleProcessing,
      attemptFailuresLast24Hours,
      deadLettersLast24Hours,
      unconfirmedLast24Hours,
      oldestPending: oldestPending ?? null,
      lastFailure: lastFailureAttempt
        ? {
            id: lastFailureAttempt.notificationJobId,
            status: lastFailureAttempt.notificationJob.status,
            failedAt: lastFailureAttempt.failedAt,
            lastError: lastFailureAttempt.notificationJob.lastError,
          }
        : null,
    };
  }

  async listRecentJobs(limit = 20): Promise<NotificationJob[]> {
    const jobs = await this.prisma.notificationJob.findMany({
      orderBy: { updatedAt: 'desc' },
      take: limit,
    });

    return jobs.map((job) => {
      try {
        return this.mapJob(job);
      } catch {
        return this.mapUndecryptableJob(job);
      }
    });
  }

  private mapJobMetadata(job: StoredNotificationJob) {
    return {
      id: job.id,
      type: this.normalizeType(job.type),
      status: job.status,
      attempts: job.attempts,
      maxAttempts: job.maxAttempts,
      nextRunAt: job.nextRunAt,
      lockedAt: job.lockedAt,
      sentAt: job.sentAt,
      failedAt: job.failedAt,
      lastError: job.lastError,
      provider: job.provider,
      providerMessageId: job.providerMessageId,
      correlationId: job.correlationId,
      userId: job.userId ?? null,
      goalId: job.goalId ?? null,
      dedupeKey: job.dedupeKey ?? null,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
    };
  }

  private mapJob(job: StoredNotificationJob): NotificationJob {
    return {
      ...this.mapJobMetadata(job),
      payload: this.decryptPayload(job.payloadJson),
    } as NotificationJob;
  }

  private mapUndecryptableJob(job: StoredNotificationJob): NotificationJob {
    return {
      ...this.mapJobMetadata(job),
      payload: REDACTED_PAYLOAD,
    };
  }

  private backoffMs(attempt: number): number {
    return Math.min(30_000, 1_000 * 2 ** attempt);
  }

  private correlationId(): string {
    return getCorrelationId() ?? randomUUID();
  }

  private isMissingRecord(error: unknown): boolean {
    return (
      error !== null &&
      typeof error === 'object' &&
      'code' in error &&
      error.code === 'P2025'
    );
  }

  private encryptPayload(
    payload: OtpRequestedPayload | ReadinessAlertPayload,
  ): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.encryptionKey(), iv);
    const ciphertext = Buffer.concat([
      cipher.update(JSON.stringify(payload), 'utf8'),
      cipher.final(),
    ]);
    const envelope: EncryptedPayloadEnvelope = {
      v: 1,
      iv: iv.toString('base64'),
      authTag: cipher.getAuthTag().toString('base64'),
      ciphertext: ciphertext.toString('base64'),
    };

    return JSON.stringify(envelope);
  }

  private decryptPayload(
    payloadJson: string,
  ): OtpRequestedPayload | ReadinessAlertPayload | typeof REDACTED_PAYLOAD {
    const stored = JSON.parse(payloadJson) as Record<string, unknown>;
    if (stored.redacted === true) {
      return REDACTED_PAYLOAD;
    }

    if (this.isNotificationPayload(stored)) {
      return stored;
    }

    if (!this.isEncryptedEnvelope(stored)) {
      throw new Error('Invalid notification payload');
    }

    try {
      const decipher = createDecipheriv(
        'aes-256-gcm',
        this.encryptionKey(),
        Buffer.from(stored.iv, 'base64'),
      );
      decipher.setAuthTag(Buffer.from(stored.authTag, 'base64'));
      const plaintext = Buffer.concat([
        decipher.update(Buffer.from(stored.ciphertext, 'base64')),
        decipher.final(),
      ]).toString('utf8');
      const payload = JSON.parse(plaintext) as Record<string, unknown>;
      if (!this.isNotificationPayload(payload)) {
        throw new Error('Invalid decrypted notification payload');
      }
      return payload;
    } catch {
      throw new Error('Unable to decrypt notification payload');
    }
  }

  private encryptionKey(): Buffer {
    const secret = this.config.get<string>(
      'NOTIFICATION_PAYLOAD_ENCRYPTION_KEY',
    );
    if (!secret) {
      throw new Error('Notification payload encryption key is not configured');
    }
    return createHash('sha256').update(secret, 'utf8').digest();
  }

  private isOtpPayload(
    value: Record<string, unknown>,
  ): value is Record<string, unknown> & OtpRequestedPayload {
    return typeof value.phone === 'string' && typeof value.otp === 'string';
  }

  private isReadinessPayload(
    value: Record<string, unknown>,
  ): value is Record<string, unknown> & ReadinessAlertPayload {
    return typeof value.phone === 'string' && typeof value.body === 'string';
  }

  private isNotificationPayload(
    value: Record<string, unknown>,
  ): value is Record<string, unknown> &
    (OtpRequestedPayload | ReadinessAlertPayload) {
    return this.isOtpPayload(value) || this.isReadinessPayload(value);
  }

  private normalizeType(
    type: string,
  ):
    | 'otp.requested'
    | 'weekly.summary'
    | 'risk.alert'
    | 'risk.recovery'
    | 'forecast.shortfall'
    | 'forecast.recovery' {
    if (
      type === 'weekly.summary' ||
      type === 'risk.alert' ||
      type === 'risk.recovery' ||
      type === 'forecast.shortfall' ||
      type === 'forecast.recovery'
    ) {
      return type;
    }
    return 'otp.requested' as const;
  }

  private isEncryptedEnvelope(
    value: Record<string, unknown>,
  ): value is Record<string, unknown> & EncryptedPayloadEnvelope {
    return (
      value.v === 1 &&
      typeof value.iv === 'string' &&
      typeof value.authTag === 'string' &&
      typeof value.ciphertext === 'string'
    );
  }
}
