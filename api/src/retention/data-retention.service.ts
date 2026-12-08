import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const DAY_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_DATA_RETENTION_DAYS = 30;
export const DATA_RETENTION_BATCH_SIZE = 500;
// Transaction-scoped advisory lock so only one API instance purges at a time.
export const DATA_RETENTION_LOCK_KEY = 7_314_263_801;

const TERMINAL_JOB_STATUSES = ['sent', 'unconfirmed', 'dead_letter'] as const;

export type DataRetentionResult = {
  skipped: boolean;
  abandonedSignups: number;
  otpCodes: number;
  authEvents: number;
  notificationJobs: number;
};

// Accounts that never stored customer data. Re-checked at delete time.
const holdsNoCustomerData: Prisma.UserWhereInput = {
  displayName: null,
  refreshTokens: { none: {} },
  goals: { none: {} },
  transactions: { none: {} },
  consentRecords: { none: {} },
  consentPreference: { is: null },
  alertPreference: { is: null },
};

/**
 * Confirmed account deletion is immediate (see AccountService.deleteAccount).
 * This purge removes identifying records that otherwise have no deletion
 * path: never-verified sign-ups whose phone, OTP, and request metadata would
 * be kept forever, and auth events that were never linked to an account.
 */
@Injectable()
export class DataRetentionService {
  readonly retentionDays: number;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.retentionDays =
      config.get<number>('DATA_RETENTION_DAYS') ?? DEFAULT_DATA_RETENTION_DAYS;
  }

  async purgeExpired(now = new Date()): Promise<DataRetentionResult> {
    const cutoff = new Date(now.getTime() - this.retentionDays * DAY_MS);
    const notTerminalOrRecent: Prisma.NotificationJobWhereInput = {
      OR: [
        { status: { notIn: [...TERMINAL_JOB_STATUSES] } },
        { updatedAt: { gte: cutoff } },
      ],
    };
    const recentOrVerifiedEvent: Prisma.AuthEventWhereInput = {
      OR: [{ createdAt: { gte: cutoff } }, { type: 'otp_verify_succeeded' }],
    };

    return this.prisma.$transaction(async (tx) => {
      const [lock] = await tx.$queryRaw<{ acquired: boolean }[]>`
        SELECT pg_try_advisory_xact_lock(${DATA_RETENTION_LOCK_KEY}::bigint) AS "acquired"`;
      if (!lock?.acquired) {
        return {
          skipped: true,
          abandonedSignups: 0,
          otpCodes: 0,
          authEvents: 0,
          notificationJobs: 0,
        };
      }

      // Abandoned: never verified, no customer data, and no auth activity or
      // live notification inside the retention window.
      const found = await tx.user.findMany({
        where: {
          createdAt: { lt: cutoff },
          ...holdsNoCustomerData,
          otpCodes: {
            none: {
              OR: [
                { verifiedAt: { not: null } },
                { consumedAt: { not: null } },
                { createdAt: { gte: cutoff } },
                { notificationJob: { is: notTerminalOrRecent } },
              ],
            },
          },
          authEvents: { none: recentOrVerifiedEvent },
          notificationJobs: { none: notTerminalOrRecent },
        },
        select: { id: true, phone: true },
        orderBy: { createdAt: 'asc' },
        take: DATA_RETENTION_BATCH_SIZE,
      });
      // Unlinked events (for example rate-limited requests) also count as
      // recent activity for the phone.
      const activePhones = found.length
        ? new Set(
            (
              await tx.authEvent.findMany({
                where: {
                  phone: { in: found.map((user) => user.phone) },
                  ...recentOrVerifiedEvent,
                },
                select: { phone: true },
              })
            ).map((event) => event.phone),
          )
        : new Set<string>();
      const candidates = found.filter((user) => !activePhones.has(user.phone));
      const userIds = candidates.map((user) => user.id);
      const phones = candidates.map((user) => user.phone);

      let notificationJobs = 0;
      let otpCodes = 0;
      let abandonedSignups = 0;
      let candidateEvents = 0;
      if (userIds.length) {
        const otpCodeIds = (
          await tx.otpCode.findMany({
            where: { userId: { in: userIds } },
            select: { id: true },
          })
        ).map((code) => code.id);
        notificationJobs = (
          await tx.notificationJob.deleteMany({
            where: {
              OR: [
                { userId: { in: userIds } },
                { otpCodeId: { in: otpCodeIds } },
              ],
              status: { in: [...TERMINAL_JOB_STATUSES] },
              updatedAt: { lt: cutoff },
            },
          })
        ).count;
        candidateEvents = (
          await tx.authEvent.deleteMany({
            where: {
              OR: [{ userId: { in: userIds } }, { phone: { in: phones } }],
              createdAt: { lt: cutoff },
            },
          })
        ).count;
        otpCodes = (
          await tx.otpCode.deleteMany({
            where: {
              userId: { in: userIds },
              createdAt: { lt: cutoff },
              verifiedAt: null,
              consumedAt: null,
            },
          })
        ).count;
        // A sign-up that gained any record meanwhile keeps its account row.
        abandonedSignups = (
          await tx.user.deleteMany({
            where: {
              id: { in: userIds },
              ...holdsNoCustomerData,
              otpCodes: { none: {} },
              authEvents: { none: {} },
              notificationJobs: { none: {} },
            },
          })
        ).count;
      }

      const unlinkedEvents = (
        await tx.authEvent.deleteMany({
          where: { userId: null, createdAt: { lt: cutoff } },
        })
      ).count;

      return {
        skipped: false,
        abandonedSignups,
        otpCodes,
        authEvents: candidateEvents + unlinkedEvents,
        notificationJobs,
      };
    });
  }
}
