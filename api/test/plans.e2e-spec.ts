import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as jwt from 'jsonwebtoken';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Saved plans (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let userSeq = 0;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => cleanDatabase());
  afterEach(async () => cleanDatabase());
  afterAll(async () => app.close());

  async function cleanDatabase() {
    if (!prisma) return;
    await prisma.$transaction([
      prisma.planEntry.deleteMany(),
      prisma.plan.deleteMany(),
      prisma.authEvent.deleteMany(),
      prisma.notificationJob.deleteMany(),
      prisma.otpCode.deleteMany(),
      prisma.transaction.deleteMany(),
      prisma.goal.deleteMany(),
      prisma.user.deleteMany(),
    ]);
  }

  async function createAuthedUser() {
    userSeq += 1;
    const user = await prisma.user.create({
      data: { phone: `+2348011${String(userSeq).padStart(6, '0')}` },
    });
    const token = jwt.sign(
      { sub: user.id, phone: user.phone },
      process.env.JWT_SECRET as string,
    );
    return { user, token };
  }

  function authed(
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    token: string,
  ) {
    return request(app.getHttpServer())
      [method](path)
      .set('Authorization', `Bearer ${token}`);
  }

  it('persists a plan across reads, isolates owners, and includes it in export and deletion', async () => {
    const owner = await createAuthedUser();
    const other = await createAuthedUser();

    await request(app.getHttpServer()).get('/plan').expect(401);

    const created = await authed('post', '/plan/entries', owner.token)
      .send({
        kind: 'income',
        name: 'Salary',
        amountKobo: 10_000_000,
        dueOn: '2027-02-15',
        startsOn: '2027-02-15',
        cadence: 'monthly',
      })
      .expect(201);
    const entryId = (created.body as { id: string }).id;

    await authed('post', '/plan/entries', owner.token)
      .send({
        kind: 'essential',
        name: 'Essentials',
        amountKobo: 7_000_000,
        dueOn: '2027-02-01',
        cadence: 'one_off',
      })
      .expect(201);

    const firstRead = await authed('get', '/plan', owner.token).expect(200);
    const firstPlan = firstRead.body as {
      currency: string;
      entries: Array<{ id: string; name: string }>;
    };
    expect(firstPlan.currency).toBe('NGN');
    expect(firstPlan.entries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: entryId, name: 'Salary' }),
      ]),
    );

    const secondRead = await authed('get', '/plan', owner.token).expect(200);
    expect((secondRead.body as { entries: unknown[] }).entries).toHaveLength(2);

    await authed('patch', `/plan/entries/${entryId}`, other.token)
      .send({ name: 'Stolen' })
      .expect(404);
    await authed('delete', `/plan/entries/${entryId}`, other.token).expect(404);
    await authed('get', '/plan', other.token)
      .expect(200)
      .expect((response) => {
        expect((response.body as { entries: unknown[] }).entries).toEqual([]);
      });

    await authed('patch', `/plan/entries/${entryId}`, owner.token)
      .send({ amountKobo: 11_000_000, cadence: 'biweekly' })
      .expect(200)
      .expect((response) => {
        expect(response.body).toMatchObject({
          amountKobo: 11_000_000,
          cadence: 'biweekly',
        });
      });

    await authed('post', '/plan/entries', owner.token)
      .send({
        kind: 'bill',
        name: 'Nope',
        amountKobo: 1,
        dueOn: '2027-02-01',
        cadence: 'one_off',
      })
      .expect(400);

    const exported = await authed('get', '/account/export', owner.token).expect(
      200,
    );
    const exportBody = exported.body as {
      plan: {
        currency: string;
        entries: Array<{ name: string; amountKobo: number }>;
      } | null;
    };
    expect(exportBody.plan?.currency).toBe('NGN');
    expect(exportBody.plan?.entries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'Salary', amountKobo: 11_000_000 }),
      ]),
    );

    await authed('delete', '/account', owner.token)
      .send({ confirmation: 'DELETE' })
      .expect(200);
    await expect(
      prisma.planEntry.count({ where: { userId: owner.user.id } }),
    ).resolves.toBe(0);
    await expect(
      prisma.plan.count({ where: { userId: owner.user.id } }),
    ).resolves.toBe(0);
  });
});
