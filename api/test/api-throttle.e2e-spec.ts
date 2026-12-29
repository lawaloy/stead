import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

describe('General API throttle (e2e)', () => {
  let app: INestApplication<App>;
  const previousLimit = process.env.API_THROTTLE_LIMIT;
  const previousTtl = process.env.API_THROTTLE_TTL_MS;

  beforeAll(async () => {
    process.env.API_THROTTLE_LIMIT = '3';
    process.env.API_THROTTLE_TTL_MS = '60000';
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    process.env.API_THROTTLE_LIMIT = previousLimit;
    process.env.API_THROTTLE_TTL_MS = previousTtl;
    await app.close();
  });

  it('returns 429 with Retry-After after excess requests and still serves health checks', async () => {
    await request(app.getHttpServer()).get('/auth/countries').expect(200);
    await request(app.getHttpServer()).get('/auth/countries').expect(200);
    await request(app.getHttpServer()).get('/auth/countries').expect(200);
    const blocked = await request(app.getHttpServer())
      .get('/auth/countries')
      .expect(429);
    expect(blocked.headers['retry-after']).toEqual(expect.any(String));
    expect(blocked.body).toMatchObject({
      statusCode: 429,
    });
    await request(app.getHttpServer()).get('/health').expect(200);
  });
});
