import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { BadRequestException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthTelemetryService } from './auth-telemetry.service';
import { PrismaService } from '../prisma/prisma.service';
import { NOTIFICATION_PUBLISHER } from '../notifications/notification-publisher';
import { CountriesService } from '../countries/countries.service';

describe('AuthService resend keeps the replaced code valid until its expiry', () => {
  let service: AuthService;
  let prisma: {
    $transaction: jest.Mock;
    $executeRaw: jest.Mock;
    authEvent: { create: jest.Mock };
    otpCode: {
      findUnique: jest.Mock;
      findFirst: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    user: { findUnique: jest.Mock };
    refreshToken: {
      create: jest.Mock;
      findUnique: jest.Mock;
      findMany: jest.Mock;
      groupBy: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
  };
  let jwt: { signAsync: jest.Mock };

  const latestCreatedAt = new Date(Date.now() - 30_000);
  const latest = async (overrides: Record<string, unknown> = {}) => ({
    id: 'otp_latest',
    codeHash: await bcrypt.hash('222222', 1),
    verifyAttempts: 0,
    createdAt: latestCreatedAt,
    expiresAt: new Date(Date.now() + 9 * 60_000),
    consumedAt: null,
    ...overrides,
  });
  const previous = async (overrides: Record<string, unknown> = {}) => ({
    id: 'otp_previous',
    codeHash: await bcrypt.hash('111111', 1),
    verifyAttempts: 0,
    createdAt: new Date(Date.now() - 90_000),
    expiresAt: new Date(Date.now() + 8 * 60_000),
    consumedAt: null,
    ...overrides,
  });

  beforeEach(async () => {
    prisma = {
      $transaction: jest.fn(
        (callback: (transaction: typeof prisma) => unknown) => callback(prisma),
      ),
      $executeRaw: jest.fn().mockResolvedValue(1),
      authEvent: { create: jest.fn() },
      otpCode: {
        findUnique: jest.fn().mockResolvedValue(null),
        findFirst: jest.fn(),
        update: jest.fn().mockResolvedValue({}),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      user: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ id: 'user_1', phone: '+2348012345678' }),
      },
      refreshToken: {
        create: jest.fn().mockResolvedValue({ id: 'rt_1' }),
        findUnique: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        groupBy: jest.fn().mockResolvedValue([]),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
    };
    jwt = { signAsync: jest.fn().mockResolvedValue('jwt_token') };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: NOTIFICATION_PUBLISHER,
          useValue: { publishOtpRequested: jest.fn() },
        },
        { provide: JwtService, useValue: jwt },
        {
          provide: AuthTelemetryService,
          useValue: {
            recordEvent: jest.fn(),
            countRecentEvents: jest.fn().mockResolvedValue(0),
          },
        },
        { provide: ConfigService, useValue: { get: jest.fn() } },
        {
          provide: CountriesService,
          useValue: {
            requireAuthCountry: jest.fn((iso: string) =>
              Promise.resolve({ iso, authEnabled: true }),
            ),
          },
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('verifies the immediate predecessor and consumes it, then every live code', async () => {
    prisma.otpCode.findFirst
      .mockResolvedValueOnce(await latest())
      .mockResolvedValueOnce(await previous());

    await expect(
      service.verifyOtp('08012345678', 'NG', '111111'),
    ).resolves.toMatchObject({ token: 'jwt_token' });

    expect(prisma.otpCode.findFirst).toHaveBeenLastCalledWith({
      where: {
        userId: 'user_1',
        id: { not: 'otp_latest' },
        consumedAt: null,
        expiresAt: { gt: expect.any(Date) as unknown },
        createdAt: { lt: latestCreatedAt },
      },
      orderBy: { createdAt: 'desc' },
    });
    expect(prisma.otpCode.updateMany).toHaveBeenNthCalledWith(1, {
      where: {
        id: 'otp_previous',
        consumedAt: null,
        expiresAt: { gt: expect.any(Date) as unknown },
      },
      data: { consumedAt: expect.any(Date) as unknown },
    });
    expect(prisma.otpCode.updateMany).toHaveBeenNthCalledWith(2, {
      where: { userId: 'user_1', consumedAt: null },
      data: { consumedAt: expect.any(Date) as unknown },
    });
    // Success stores the verification replay; no failed attempt is charged.
    expect(prisma.otpCode.update).not.toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          verifyAttempts: expect.any(Number) as unknown,
        }) as unknown,
      }),
    );
  });

  it('does not look past the newest code when it matches', async () => {
    prisma.otpCode.findFirst.mockResolvedValueOnce(await latest());

    await service.verifyOtp('08012345678', 'NG', '222222');

    expect(prisma.otpCode.findFirst).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['there is no live predecessor', null],
    ['the predecessor is locked', { verifyAttempts: 5 }],
    ['the lookup returns the newest code itself', { id: 'otp_latest' }],
  ])(
    'charges a mismatch to the newest code when %s',
    async (_case, overrides) => {
      prisma.otpCode.findFirst
        .mockResolvedValueOnce(await latest())
        .mockResolvedValueOnce(
          overrides === null ? null : await previous(overrides),
        );

      await expect(
        service.verifyOtp('08012345678', 'NG', '111111'),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.otpCode.update).toHaveBeenCalledWith({
        where: { id: 'otp_latest' },
        data: { verifyAttempts: 1, consumedAt: undefined },
      });
      expect(jwt.signAsync).not.toHaveBeenCalled();
    },
  );

  it('rejects a wrong code that matches neither live code', async () => {
    prisma.otpCode.findFirst
      .mockResolvedValueOnce(await latest())
      .mockResolvedValueOnce(await previous());

    await expect(
      service.verifyOtp('08012345678', 'NG', '333333'),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.otpCode.update).toHaveBeenCalledTimes(1);
    expect(prisma.otpCode.update).toHaveBeenCalledWith({
      where: { id: 'otp_latest' },
      data: { verifyAttempts: 1, consumedAt: undefined },
    });
  });
});
