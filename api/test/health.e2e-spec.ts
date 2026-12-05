import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'stead-test-secret-12345';
process.env.NOTIFICATION_PAYLOAD_ENCRYPTION_KEY =
  process.env.NOTIFICATION_PAYLOAD_ENCRYPTION_KEY ||
  'stead-test-notification-key-1234567890';
process.env.AUTH_DEVICE_IDENTIFIER_SECRET =
  process.env.AUTH_DEVICE_IDENTIFIER_SECRET ||
  'stead-test-device-identifier-key-1234567890';
process.env.AUTH_OTP_VERIFICATION_ENCRYPTION_KEY =
  process.env.AUTH_OTP_VERIFICATION_ENCRYPTION_KEY ||
  'stead-test-otp-verification-key-1234567890';

describe('Health endpoints (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('answers liveness without authentication', async () => {
    await request(app.getHttpServer())
      .get('/health')
      .expect(200)
      .expect({ status: 'ok' });
  });

  it('reports database and queue readiness from the real database', async () => {
    const response = await request(app.getHttpServer())
      .get('/health/ready')
      .expect(200);
    const body = response.body as {
      status: string;
      database: { status: string };
      notificationQueue: { status: string; pending: number };
      backgroundTasks: Record<string, { status: string }>;
    };
    expect(['ok', 'degraded']).toContain(body.status);
    expect(body.database.status).toBe('ok');
    expect(body.notificationQueue.status).not.toBe('fail');
    expect(typeof body.notificationQueue.pending).toBe('number');
    expect(Object.keys(body.backgroundTasks).sort()).toEqual([
      'alerts.scheduler',
      'data.retention',
      'notifications.poll',
    ]);
  });
});
