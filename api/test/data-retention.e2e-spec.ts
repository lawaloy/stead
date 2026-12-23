import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';
import { DataRetentionService } from '../src/retention/data-retention.service';

const DAY_MS = 24 * 60 * 60 * 1000;

describe('Data retention purge (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let retention: DataRetentionService;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    retention = app.get(DataRetentionService);
  });

  beforeEach(async () => cleanDatabase());
  afterEach(async () => cleanDatabase());
  afterAll(async () => app.close());

  async function cleanDatabase() {
    if (!prisma) return;
    await prisma.$transaction([
      prisma.refreshToken.deleteMany(),
      prisma.consentRecord.deleteMany(),
      prisma.consentPreference.deleteMany(),
      prisma.alertState.deleteMany(),
      prisma.alertPreference.deleteMany(),
      prisma.authEvent.deleteMany(),
      prisma.notificationJob.deleteMany(),
      prisma.otpCode.deleteMany(),
      prisma.transaction.deleteMany(),
      prisma.goal.deleteMany(),
      prisma.user.deleteMany(),
    ]);
  }

  const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);

  async function abandonedSignup(phone: string, ageDays: number) {
    const at = daysAgo(ageDays);
    const user = await prisma.user.create({
      data: { phone, createdAt: at, updatedAt: at },
    });
    const otp = await prisma.otpCode.create({
      data: {
        userId: user.id,
        codeHash: 'hash',
        requestKeyHash: randomUUID(),
        expiresAt: new Date(at.getTime() + 10 * 60 * 1000),
        ip: '203.0.113.7',
        userAgent: 'retention-test',
        createdAt: at,
      },
    });
    await prisma.authEvent.create({
      data: {
        type: 'otp_requested',
        phone,
        countryIso: 'NG',
        userId: user.id,
        otpCodeId: otp.id,
        createdAt: at,
      },
    });
    const job = await prisma.notificationJob.create({
      data: {
        type: 'otp.sms',
        payloadJson: '{}',
        status: 'sent',
        userId: user.id,
        otpCodeId: otp.id,
        createdAt: at,
        updatedAt: at,
      },
    });
    await prisma.notificationFailureAttempt.create({
      data: {
        notificationJobId: job.id,
        attemptNumber: 1,
        terminal: false,
        failedAt: at,
      },
    });
    return user;
  }

  it('purges sign-ups abandoned for 31 days but keeps 29-day-old ones', async () => {
    const expired = await abandonedSignup('+2348010000031', 31);
    const recent = await abandonedSignup('+2348010000029', 29);

    const result = await retention.purgeExpired();

    expect(result).toEqual({
      skipped: false,
      abandonedSignups: 1,
      otpCodes: 1,
      authEvents: 1,
      notificationJobs: 1,
    });
    await expect(
      prisma.user.findUnique({ where: { id: expired.id } }),
    ).resolves.toBeNull();
    for (const where of [{ userId: expired.id }]) {
      await expect(prisma.otpCode.count({ where })).resolves.toBe(0);
      await expect(prisma.authEvent.count({ where })).resolves.toBe(0);
      await expect(prisma.notificationJob.count({ where })).resolves.toBe(0);
    }
    await expect(
      prisma.authEvent.count({ where: { phone: expired.phone } }),
    ).resolves.toBe(0);
    await expect(prisma.notificationFailureAttempt.count()).resolves.toBe(1);

    await expect(
      prisma.user.findUnique({ where: { id: recent.id } }),
    ).resolves.not.toBeNull();
    await expect(
      prisma.otpCode.count({ where: { userId: recent.id } }),
    ).resolves.toBe(1);
    await expect(
      prisma.notificationJob.count({ where: { userId: recent.id } }),
    ).resolves.toBe(1);
  });

  it('keeps an old sign-up that requested a new OTP inside the window', async () => {
    const user = await abandonedSignup('+2348010000041', 40);
    await prisma.authEvent.create({
      data: {
        type: 'otp_request_rate_limited',
        phone: user.phone,
        countryIso: 'NG',
        createdAt: daysAgo(2),
      },
    });

    await expect(retention.purgeExpired()).resolves.toMatchObject({
      abandonedSignups: 0,
    });
    await expect(prisma.user.count({ where: { id: user.id } })).resolves.toBe(
      1,
    );
  });

  it('never touches verified or active customers, however old', async () => {
    const at = daysAgo(90);
    const active = await prisma.user.create({
      data: { phone: '+2348010000090', createdAt: at, updatedAt: at },
    });
    await prisma.refreshToken.create({
      data: {
        userId: active.id,
        tokenHash: randomUUID(),
        familyId: randomUUID(),
        familyCreatedAt: at,
        expiresAt: daysAgo(60),
        createdAt: at,
      },
    });
    const goal = await prisma.goal.create({
      data: {
        userId: active.id,
        name: 'Rent',
        amountTotalKobo: 100_000n,
        dueDate: daysAgo(-30),
        createdAt: at,
      },
    });
    await prisma.transaction.create({
      data: {
        userId: active.id,
        goalId: goal.id,
        amountKobo: 5_000n,
        direction: 'in',
        occurredAt: at,
        createdAt: at,
      },
    });
    await prisma.authEvent.create({
      data: {
        type: 'otp_verify_succeeded',
        phone: active.phone,
        countryIso: 'NG',
        userId: active.id,
        createdAt: at,
      },
    });
    // Verified once, then the refresh session was removed: still a customer.
    const verifiedOnly = await prisma.user.create({
      data: { phone: '+2348010000091', createdAt: at, updatedAt: at },
    });
    await prisma.otpCode.create({
      data: {
        userId: verifiedOnly.id,
        codeHash: 'hash',
        requestKeyHash: randomUUID(),
        expiresAt: at,
        verifiedAt: at,
        consumedAt: at,
        createdAt: at,
      },
    });

    await expect(retention.purgeExpired()).resolves.toMatchObject({
      abandonedSignups: 0,
      authEvents: 0,
    });
    await expect(prisma.user.count()).resolves.toBe(2);
    await expect(prisma.goal.count()).resolves.toBe(1);
    await expect(prisma.transaction.count()).resolves.toBe(1);
    await expect(prisma.refreshToken.count()).resolves.toBe(1);
    await expect(prisma.authEvent.count()).resolves.toBe(1);
    await expect(prisma.otpCode.count()).resolves.toBe(1);
  });

  it('purges unlinked auth events only after the window', async () => {
    for (const [phone, age] of [
      ['+2348010000101', 31],
      ['+2348010000102', 29],
    ] as const) {
      await prisma.authEvent.create({
        data: {
          type: 'otp_request_rate_limited',
          phone,
          countryIso: 'NG',
          ip: '203.0.113.9',
          createdAt: daysAgo(age),
        },
      });
    }

    await expect(retention.purgeExpired()).resolves.toMatchObject({
      authEvents: 1,
    });
    await expect(
      prisma.authEvent.findMany({ select: { phone: true } }),
    ).resolves.toEqual([{ phone: '+2348010000102' }]);
  });

  it('is idempotent and safe to run concurrently', async () => {
    await abandonedSignup('+2348010000201', 45);
    await abandonedSignup('+2348010000202', 45);

    const results = await Promise.all([
      retention.purgeExpired(),
      retention.purgeExpired(),
    ]);
    const purged = results.reduce(
      (total, result) => total + result.abandonedSignups,
      0,
    );

    expect(purged).toBe(2);
    await expect(prisma.user.count()).resolves.toBe(0);
    await expect(retention.purgeExpired()).resolves.toEqual({
      skipped: false,
      abandonedSignups: 0,
      otpCodes: 0,
      authEvents: 0,
      notificationJobs: 0,
    });
  });
});
