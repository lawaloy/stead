import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as jwt from 'jsonwebtoken';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/app.setup';
import { PrismaService } from './../src/prisma/prisma.service';
import type {
  DashboardStabilityResponse as DashboardBody,
  TransactionImportPreview,
  BalanceSheet,
} from './../src/contracts/generated/types.gen';

type GoalBody = {
  id: string;
  userId: string;
  name: string;
  amountTotalKobo: number;
  dueDate: string;
  monthlyIncomeKobo: number | null;
  isActive: boolean;
  status: 'active' | 'completed' | 'cancelled' | 'replaced';
  endedAt: string | null;
};

type TransactionBody = {
  id: string;
  userId: string;
  goalId: string | null;
  amountKobo: number;
  direction: 'in' | 'out';
  occurredAt: string;
  note: string | null;
};

describe('Finance flows (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let userSeq = 0;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();

    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await cleanDatabase();
  });

  afterEach(async () => {
    await cleanDatabase();
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  async function cleanDatabase() {
    if (!prisma) return;

    await prisma.$transaction([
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
    const phone = `+2348010${String(userSeq).padStart(6, '0')}`;
    const user = await prisma.user.create({
      data: { phone },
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

  it('reconciles account cutoffs, goal allocations and transfers before releasing spending estimates', async () => {
    const { token } = await createAuthedUser();
    const other = await createAuthedUser();
    const today = new Date().toISOString().slice(0, 10);
    const occurredAt = today + 'T12:00:00.000Z';
    const input = {
      name: 'Current',
      currency: 'NGN',
      openingKobo: 4_000_000,
      openingOn: today,
      closingKobo: 6_000_000,
      checkedOn: today,
      coverage: 'complete',
    };
    const sheet = async (): Promise<BalanceSheet> =>
      (await authed('get', '/balances', token).expect(200))
        .body as BalanceSheet;
    const dashboard = async (): Promise<DashboardBody> =>
      (await authed('get', '/dashboard/stability', token).expect(200))
        .body as DashboardBody;
    await request(app.getHttpServer()).get('/balances').expect(401);
    const goal = (
      await authed('post', '/goals', token)
        .send({
          name: 'Rent',
          amountTotalKobo: 3_500_000,
          dueDate: '2099-12-01T12:00:00Z',
        })
        .expect(201)
    ).body as GoalBody;
    expect(await dashboard()).toMatchObject({
      balanceIssues: expect.arrayContaining([
        expect.stringContaining('Add an account'),
      ]) as unknown,
      metrics: { safeToSpendKobo: 0 },
    });
    await authed('post', '/balances', token)
      .send({ ...input, currency: 'USD' })
      .expect(400);
    for (const invalid of [
      { openingKobo: '' },
      { closingKobo: false },
      { name: 42 },
    ]) {
      await authed('post', '/balances', token)
        .send({ ...input, ...invalid })
        .expect(400);
    }
    await authed('post', '/balances', token)
      .send({ ...input, openingOn: '2025-02-29' })
      .expect(400);
    await authed('post', '/balances', token).send(input).expect(201);
    const [first] = (await sheet()).accounts;
    const cashAccountId = first.id;
    await authed('post', '/balances', other.token)
      .send({ ...input, id: cashAccountId })
      .expect(404);
    const income = {
      direction: 'in',
      occurredAt,
      amountKobo: 3_000_000,
      cashAccountId,
    };
    await authed('post', '/transactions', other.token).send(income).expect(404);
    await authed('post', '/transactions', token)
      .send({ ...income, occurredAt: '2020-01-01T12:00:00Z' })
      .expect(201);
    await authed('post', '/transactions', token)
      .send({ ...income, goalId: goal.id })
      .expect(201);
    expect(await dashboard()).toMatchObject({
      metrics: { estimatedBalanceKobo: 7_000_000, safeToSpendKobo: 0 },
    });
    await authed('post', '/transactions', token)
      .send({ ...income, direction: 'out', amountKobo: 1_000_000 })
      .expect(201);
    expect(await sheet()).toMatchObject({
      issues: [],
      totalKobo: 6_000_000,
      externalIncomeKobo: 3_000_000,
      accounts: [
        { openingOn: today, calculatedKobo: 6_000_000, differenceKobo: 0 },
      ],
    });
    expect(await dashboard()).toMatchObject({
      balanceIssues: [],
      unassignedKobo: 3_000_000,
      metrics: {
        goalSavedKobo: 3_000_000,
        remainingObligationKobo: 500_000,
        safeToSpendKobo: 2_500_000,
      },
    });
    await authed('post', '/balances', token)
      .send({
        ...input,
        name: 'Savings',
        openingKobo: 0,
        closingKobo: 1_000_000,
      })
      .expect(201);
    const savings = (await sheet()).accounts[1].id;
    const transfer = {
      ...income,
      transferRef: 'move-1',
      amountKobo: 1_000_000,
    };
    await authed('post', '/transactions', token)
      .send({ ...transfer, direction: 'out' })
      .expect(201);
    expect(await dashboard()).toMatchObject({
      balanceIssues: expect.arrayContaining([
        expect.stringContaining('move-1'),
      ]) as unknown,
      metrics: { safeToSpendKobo: 0 },
    });
    await authed('post', '/transactions', token)
      .send({ ...transfer, cashAccountId: savings })
      .expect(201);
    await authed('post', '/balances', token)
      .send({ ...input, id: cashAccountId, closingKobo: 5_000_000 })
      .expect(201);
    expect(await sheet()).toMatchObject({
      issues: [],
      totalKobo: 6_000_000,
      externalIncomeKobo: 3_000_000,
      accounts: [{ calculatedKobo: 5_000_000 }, { calculatedKobo: 1_000_000 }],
    });
    const exported = await authed('get', '/account/export', token).expect(200);
    expect(exported.body).toMatchObject({
      cashAccounts: expect.arrayContaining([
        expect.objectContaining({ id: cashAccountId, openingKobo: 4_000_000 }),
      ]) as unknown,
    });
    await authed('delete', '/account', token)
      .send({ confirmation: 'DELETE' })
      .expect(200);
    expect(
      await prisma.cashAccount.count({ where: { id: cashAccountId } }),
    ).toBe(0);
  });

  it('scopes import retries by account and requires explicit review of potential duplicate spending', async () => {
    const { token } = await createAuthedUser();
    const { token: foreign } = await createAuthedUser();
    const day = new Date().toISOString().slice(0, 10);
    const input = {
      currency: 'NGN',
      openingOn: day,
      checkedOn: day,
      openingKobo: 3_000_000,
      closingKobo: 1_000_000,
      coverage: 'complete',
    };
    for (const name of ['A', 'B'])
      await authed('post', '/balances', token)
        .send({ ...input, name })
        .expect(201);
    const sheet = async (): Promise<BalanceSheet> =>
      (await authed('get', '/balances', token).expect(200))
        .body as BalanceSheet;
    const [a, b] = (await sheet()).accounts;
    const csv = 'date,description,amount,type\n' + day + ',Bank text,10000,out';
    const data = { csv, cashAccountId: a.id, rowNumbers: [2] };
    await authed('post', '/transactions', token)
      .send({
        cashAccountId: a.id,
        amountKobo: 1_000_000,
        direction: 'out',
        occurredAt: day + 'T05:00:00Z',
        note: 'Manual',
      })
      .expect(201);
    await authed('post', '/transactions/import', foreign)
      .send(data)
      .expect(404);
    const preview = await authed('post', '/transactions/import/preview', token)
      .send(data)
      .expect(201);
    expect(preview.body).toMatchObject({
      readyCount: 0,
      rows: [{ possibleDuplicate: true, duplicate: false }],
    });
    await authed('post', '/transactions/import', token)
      .send(data)
      .expect(201, { importedCount: 1, duplicateCount: 0 });
    await authed('post', '/transactions/import', token)
      .send(data)
      .expect(201, { importedCount: 0, duplicateCount: 1 });
    await authed('post', '/transactions/import', token)
      .send({ ...data, cashAccountId: b.id })
      .expect(201, { importedCount: 1, duplicateCount: 0 });
    const before = await sheet();
    expect(before.possibleDuplicates).toHaveLength(1);
    const ids = before.possibleDuplicates[0].map((row) => row.id);
    await authed('patch', '/balances', foreign).send({ ids }).expect(409);
    await authed('patch', '/balances', token).send({ ids }).expect(200);
    expect((await sheet()).possibleDuplicates).toEqual([]);
    await authed('patch', '/balances', token).send({ ids }).expect(409);
    await authed('patch', '/transactions/' + ids[0], token)
      .send({ note: 'review again' })
      .expect(200);
    expect((await sheet()).possibleDuplicates).toHaveLength(1);
    await authed('delete', '/transactions/' + ids[0], token).expect(200);
    expect((await sheet()).possibleDuplicates).toHaveLength(0);
  });

  it('rejects unauthenticated finance reads and writes', async () => {
    await request(app.getHttpServer()).get('/goals/active').expect(401);
    await request(app.getHttpServer()).get('/goals').expect(401);
    await request(app.getHttpServer())
      .post('/goals')
      .send({
        name: 'Rent',
        amountTotalKobo: 100_000,
        dueDate: '2026-12-01T00:00:00.000Z',
      })
      .expect(401);
    await request(app.getHttpServer())
      .patch('/goals/goal_unauth')
      .send({ isActive: false })
      .expect(401);
    await request(app.getHttpServer())
      .post('/goals/goal_unauth/end')
      .send({ status: 'cancelled' })
      .expect(401);
    await request(app.getHttpServer()).get('/transactions').expect(401);
    await request(app.getHttpServer())
      .post('/transactions')
      .send({
        direction: 'in',
        amountKobo: 1_000,
        occurredAt: '2026-01-01T00:00:00.000Z',
      })
      .expect(401);
    await request(app.getHttpServer())
      .post('/transactions/import/preview')
      .send({ csv: 'date,description,amount,type' })
      .expect(401);
    await request(app.getHttpServer())
      .post('/transactions/import')
      .send({ csv: 'date,description,amount,type', rowNumbers: [2] })
      .expect(401);
    await request(app.getHttpServer())
      .delete('/transactions/tx_unauth')
      .expect(401);
    await request(app.getHttpServer()).get('/dashboard/stability').expect(401);
  });

  it('rejects expired, claim-incomplete, and wrongly signed finance tokens', async () => {
    const { user } = await createAuthedUser();
    const secret = process.env.JWT_SECRET as string;
    const expired = jwt.sign(
      {
        sub: user.id,
        phone: user.phone,
        exp: Math.floor(Date.now() / 1000) - 60,
      },
      secret,
    );
    const missingSub = jwt.sign({ phone: user.phone }, secret);
    const wrongSecret = jwt.sign(
      { sub: user.id, phone: user.phone },
      'wrong-finance-jwt-secret',
    );
    const encodeJwtPart = (value: unknown) =>
      Buffer.from(JSON.stringify(value)).toString('base64url');
    const unsigned = `${encodeJwtPart({ alg: 'none', typ: 'JWT' })}.${encodeJwtPart(
      { sub: user.id, phone: user.phone },
    )}.`;

    await request(app.getHttpServer())
      .get('/goals/active')
      .set('Authorization', `Bearer ${expired}`)
      .expect(401);
    await request(app.getHttpServer())
      .get('/dashboard/stability')
      .set('Authorization', `Bearer ${missingSub}`)
      .expect(401);
    await request(app.getHttpServer())
      .post('/transactions')
      .set('Authorization', `Bearer ${wrongSecret}`)
      .send({
        direction: 'in',
        amountKobo: 1_000,
        occurredAt: '2026-01-01T00:00:00.000Z',
      })
      .expect(401);
    await request(app.getHttpServer())
      .get('/goals/active')
      .set('Authorization', `Bearer ${unsigned}`)
      .expect(401);
  });

  it('creates a goal, records in/out transactions, and aggregates dashboard metrics', async () => {
    const { user, token } = await createAuthedUser();
    const dueDate = '2099-01-15T00:00:00.000Z';

    const createdGoal = await authed('post', '/goals', token)
      .send({
        name: 'School fees',
        amountTotalKobo: 500_000,
        dueDate,
        monthlyIncomeKobo: 400_000,
      })
      .expect(201);
    const goal = createdGoal.body as GoalBody;

    expect(goal).toMatchObject({
      userId: user.id,
      name: 'School fees',
      amountTotalKobo: 500_000,
      monthlyIncomeKobo: 400_000,
      isActive: true,
    });

    const linkedIn = await authed('post', '/transactions', token)
      .send({
        direction: 'in',
        amountKobo: 200_000,
        occurredAt: '2026-01-02T00:00:00.000Z',
        goalId: goal.id,
        note: 'Salary slice',
      })
      .expect(201);
    await authed('post', '/transactions', token)
      .send({
        direction: 'out',
        amountKobo: 50_000,
        occurredAt: '2026-01-03T00:00:00.000Z',
        goalId: goal.id,
      })
      .expect(201);
    await authed('post', '/transactions', token)
      .send({
        direction: 'in',
        amountKobo: 30_000,
        occurredAt: '2026-01-04T00:00:00.000Z',
      })
      .expect(201);

    const listed = await authed('get', '/transactions', token).expect(200);
    expect(listed.body as TransactionBody[]).toHaveLength(3);

    const dashboard = await authed('get', '/dashboard/stability', token).expect(
      200,
    );
    const body = dashboard.body as DashboardBody;

    expect(body).toMatchObject({
      ok: true,
      goal: {
        id: goal.id,
        name: 'School fees',
        amountTotalKobo: 500_000,
        monthlyIncomeKobo: 400_000,
      },
      metrics: {
        remainingObligationKobo: 350_000,
        readinessPct: 30,
        goalSavedKobo: 150_000,
        estimatedBalanceKobo: 180_000,
        safeToSpendKobo: 0,
        cashShortfallKobo: 320_000,
      },
    });

    const linkedInBody = linkedIn.body as TransactionBody;
    await authed('patch', `/transactions/${linkedInBody.id}`, token)
      .send({ amountKobo: 250_000 })
      .expect(200);

    const afterUpdate = await authed(
      'get',
      '/dashboard/stability',
      token,
    ).expect(200);
    expect(afterUpdate.body as DashboardBody).toMatchObject({
      ok: true,
      metrics: {
        goalSavedKobo: 200_000,
        estimatedBalanceKobo: 230_000,
        remainingObligationKobo: 300_000,
      },
    });
  });

  it('protects rent from spending and reflects unlinked withdrawals without borrowing from future pay', async () => {
    const { token } = await createAuthedUser();
    const created = await authed('post', '/goals', token)
      .send({
        name: 'Annual rent',
        amountTotalKobo: 120_000_000,
        dueDate: '2099-12-01T00:00:00.000Z',
      })
      .expect(201);
    const goalId = (created.body as GoalBody).id;
    const occurredAt = new Date().toISOString();
    const date = occurredAt.slice(0, 10);
    const balance = {
      name: 'Test',
      openingOn: date,
      checkedOn: date,
      openingKobo: 0,
      closingKobo: 125_000_000,
      currency: 'NGN',
      coverage: 'complete',
    };
    await authed('post', '/balances', token).send(balance).expect(201);
    const result = await authed('get', '/balances', token).expect(200);
    const cashAccountId = (result.body as { accounts: { id: string }[] })
      .accounts[0].id;
    const dashboard = async () => {
      const response = await authed(
        'get',
        '/dashboard/stability',
        token,
      ).expect(200);
      return response.body as DashboardBody;
    };

    await authed('post', '/transactions', token)
      .send({
        direction: 'in',
        amountKobo: 120_000_000,
        occurredAt,
        goalId,
        cashAccountId,
      })
      .expect(201);
    await authed('post', '/transactions', token)
      .send({
        direction: 'in',
        amountKobo: 50_000_000,
        occurredAt: '2099-01-01T12:00:00.000Z',
      })
      .expect(201);
    expect(await dashboard()).toMatchObject({
      metrics: {
        readinessPct: 100,
        estimatedBalanceKobo: 120_000_000,
        safeToSpendKobo: 0,
        cashShortfallKobo: 0,
      },
    });

    await authed('post', '/transactions', token)
      .send({
        direction: 'in',
        amountKobo: 5_000_000,
        occurredAt,
        cashAccountId,
      })
      .expect(201);
    expect(await dashboard()).toMatchObject({
      metrics: { safeToSpendKobo: 5_000_000, cashShortfallKobo: 0 },
    });

    await authed('post', '/transactions', token)
      .send({
        direction: 'out',
        amountKobo: 35_000_000,
        occurredAt,
        cashAccountId,
      })
      .expect(201);
    expect(await dashboard()).toMatchObject({
      metrics: {
        goalSavedKobo: 120_000_000,
        estimatedBalanceKobo: 90_000_000,
        readinessPct: 75,
        remainingObligationKobo: 30_000_000,
        cashShortfallKobo: 30_000_000,
        safeToSpendKobo: 0,
      },
    });
  });

  it('keeps a single active goal when creating a replacement or reactivating an older one', async () => {
    const { user, token } = await createAuthedUser();

    const first = await authed('post', '/goals', token)
      .send({
        name: 'First',
        amountTotalKobo: 100_000,
        dueDate: '2026-06-01T00:00:00.000Z',
      })
      .expect(201);
    const firstGoal = first.body as GoalBody;

    const second = await authed('post', '/goals', token)
      .send({
        name: 'Second',
        amountTotalKobo: 200_000,
        dueDate: '2026-07-01T00:00:00.000Z',
      })
      .expect(201);
    const secondGoal = second.body as GoalBody;

    const afterCreate = await authed('get', '/goals/active', token).expect(200);
    expect(afterCreate.body as GoalBody).toMatchObject({
      id: secondGoal.id,
      name: 'Second',
      isActive: true,
    });
    await expect(
      prisma.goal.count({ where: { userId: user.id, isActive: true } }),
    ).resolves.toBe(1);

    await authed('patch', `/goals/${firstGoal.id}`, token)
      .send({ isActive: true })
      .expect(200);

    const afterReactivate = await authed('get', '/goals/active', token).expect(
      200,
    );
    expect(afterReactivate.body as GoalBody).toMatchObject({
      id: firstGoal.id,
      isActive: true,
    });
    await expect(
      prisma.goal.count({ where: { userId: user.id, isActive: true } }),
    ).resolves.toBe(1);
  });

  it('edits, replaces, completes, cancels, and lists owned goal history', async () => {
    const owner = await createAuthedUser();
    const other = await createAuthedUser();

    const first = (
      await authed('post', '/goals', owner.token)
        .send({
          name: 'First rent goal',
          amountTotalKobo: 300_000,
          dueDate: '2026-11-01T00:00:00.000Z',
        })
        .expect(201)
    ).body as GoalBody;
    const linked = (
      await authed('post', '/transactions', owner.token)
        .send({
          direction: 'in',
          amountKobo: 80_000,
          occurredAt: '2026-01-20T00:00:00.000Z',
          goalId: first.id,
        })
        .expect(201)
    ).body as TransactionBody;

    const replacement = (
      await authed('post', '/goals', owner.token)
        .send({
          name: 'Replacement rent goal',
          amountTotalKobo: 400_000,
          dueDate: '2027-01-01T00:00:00.000Z',
        })
        .expect(201)
    ).body as GoalBody;

    const afterReplacement = await authed('get', '/goals', owner.token).expect(
      200,
    );
    expect(afterReplacement.body as GoalBody[]).toEqual([
      expect.objectContaining({
        id: replacement.id,
        isActive: true,
        status: 'active',
        endedAt: null,
      }),
      expect.objectContaining({
        id: first.id,
        isActive: false,
        status: 'replaced',
        endedAt: expect.any(String) as unknown,
      }),
    ]);

    await authed('patch', `/goals/${replacement.id}`, owner.token)
      .send({ name: 'Updated replacement', amountTotalKobo: 450_000 })
      .expect(200)
      .expect((response) => {
        expect(response.body as GoalBody).toMatchObject({
          id: replacement.id,
          name: 'Updated replacement',
          amountTotalKobo: 450_000,
          status: 'active',
        });
      });

    await authed('post', `/goals/${replacement.id}/end`, other.token)
      .send({ status: 'completed' })
      .expect(404);
    await authed('post', `/goals/${replacement.id}/end`, owner.token)
      .send({ status: 'completed' })
      .expect(200)
      .expect((response) => {
        expect(response.body as GoalBody).toMatchObject({
          id: replacement.id,
          isActive: false,
          status: 'completed',
          endedAt: expect.any(String) as unknown,
        });
      });
    await authed('post', `/goals/${replacement.id}/end`, owner.token)
      .send({ status: 'cancelled' })
      .expect(400);
    await authed('get', '/goals/active', owner.token).expect(404);

    const cancelled = (
      await authed('post', '/goals', owner.token)
        .send({
          name: 'Short-term goal',
          amountTotalKobo: 50_000,
          dueDate: '2027-02-01T00:00:00.000Z',
        })
        .expect(201)
    ).body as GoalBody;
    await authed('post', `/goals/${cancelled.id}/end`, owner.token)
      .send({ status: 'cancelled' })
      .expect(200);

    const history = await authed('get', '/goals', owner.token).expect(200);
    expect(history.body as GoalBody[]).toEqual([
      expect.objectContaining({ id: cancelled.id, status: 'cancelled' }),
      expect.objectContaining({ id: replacement.id, status: 'completed' }),
      expect.objectContaining({ id: first.id, status: 'replaced' }),
    ]);
    expect(
      (await authed('get', '/goals', other.token).expect(200)).body,
    ).toEqual([]);

    const transactions = await authed(
      'get',
      '/transactions',
      owner.token,
    ).expect(200);
    expect(transactions.body as TransactionBody[]).toEqual([
      expect.objectContaining({ id: linked.id, goalId: first.id }),
    ]);
  });

  it('enforces the one-active-goal unique index when a second active row is inserted', async () => {
    const { user, token } = await createAuthedUser();
    await authed('post', '/goals', token)
      .send({
        name: 'Only',
        amountTotalKobo: 100_000,
        dueDate: '2026-06-01T00:00:00.000Z',
      })
      .expect(201);

    await expect(
      prisma.goal.create({
        data: {
          userId: user.id,
          name: 'Rogue second active',
          amountTotalKobo: 50_000n,
          dueDate: new Date('2026-08-01T00:00:00.000Z'),
          isActive: true,
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('scopes goals, transactions, and dashboard totals to the authenticated user', async () => {
    const owner = await createAuthedUser();
    const other = await createAuthedUser();

    const ownerGoal = (
      await authed('post', '/goals', owner.token)
        .send({
          name: 'Owner goal',
          amountTotalKobo: 400_000,
          dueDate: '2026-09-01T00:00:00.000Z',
        })
        .expect(201)
    ).body as GoalBody;

    const ownerTx = (
      await authed('post', '/transactions', owner.token)
        .send({
          direction: 'in',
          amountKobo: 80_000,
          occurredAt: '2026-01-10T00:00:00.000Z',
          goalId: ownerGoal.id,
        })
        .expect(201)
    ).body as TransactionBody;

    await authed('get', '/goals/active', other.token).expect(404);
    await authed('patch', `/goals/${ownerGoal.id}`, other.token)
      .send({ name: 'Hijacked' })
      .expect(404);
    await authed('post', '/transactions', other.token)
      .send({
        direction: 'in',
        amountKobo: 10_000,
        occurredAt: '2026-01-11T00:00:00.000Z',
        goalId: ownerGoal.id,
      })
      .expect(404);
    await authed('patch', `/transactions/${ownerTx.id}`, other.token)
      .send({ note: 'not yours' })
      .expect(404);
    await authed('delete', `/transactions/${ownerTx.id}`, other.token).expect(
      404,
    );

    const otherGoal = (
      await authed('post', '/goals', other.token)
        .send({
          name: 'Other goal',
          amountTotalKobo: 50_000,
          dueDate: '2026-10-01T00:00:00.000Z',
        })
        .expect(201)
    ).body as GoalBody;
    await authed('post', '/transactions', other.token)
      .send({
        direction: 'in',
        amountKobo: 5_000,
        occurredAt: '2026-01-12T00:00:00.000Z',
        goalId: otherGoal.id,
      })
      .expect(201);

    const otherList = await authed('get', '/transactions', other.token).expect(
      200,
    );
    expect(otherList.body as TransactionBody[]).toEqual([
      expect.objectContaining({ amountKobo: 5_000, goalId: otherGoal.id }),
    ]);
    expect(
      (otherList.body as TransactionBody[]).some(
        (row) => row.id === ownerTx.id,
      ),
    ).toBe(false);

    const ownerDashboard = await authed(
      'get',
      '/dashboard/stability',
      owner.token,
    ).expect(200);
    expect(ownerDashboard.body as DashboardBody).toMatchObject({
      ok: true,
      goal: { id: ownerGoal.id },
      metrics: {
        goalSavedKobo: 80_000,
        estimatedBalanceKobo: 80_000,
      },
    });
  });

  it('rejects zero-amount goals and transactions through the HTTP validation pipe', async () => {
    const { token } = await createAuthedUser();

    await authed('post', '/goals', token)
      .send({
        name: 'Invalid',
        amountTotalKobo: 0,
        dueDate: '2026-06-01T00:00:00.000Z',
      })
      .expect(400);

    await authed('post', '/transactions', token)
      .send({
        direction: 'in',
        amountKobo: 0,
        occurredAt: '2026-01-01T00:00:00.000Z',
      })
      .expect(400);
  });

  it('recomputes dashboard remaining obligation after a goal amount update', async () => {
    const { token } = await createAuthedUser();
    const goal = (
      await authed('post', '/goals', token)
        .send({
          name: 'Rent',
          amountTotalKobo: 300_000,
          dueDate: '2026-11-01T00:00:00.000Z',
        })
        .expect(201)
    ).body as GoalBody;

    await authed('post', '/transactions', token)
      .send({
        direction: 'in',
        amountKobo: 80_000,
        occurredAt: '2026-01-20T00:00:00.000Z',
        goalId: goal.id,
      })
      .expect(201);

    await authed('patch', `/goals/${goal.id}`, token)
      .send({ amountTotalKobo: 200_000 })
      .expect(200)
      .expect((response) => {
        expect(response.body as GoalBody).toMatchObject({
          id: goal.id,
          amountTotalKobo: 200_000,
          isActive: true,
        });
      });

    const dashboard = await authed('get', '/dashboard/stability', token).expect(
      200,
    );
    expect(dashboard.body as DashboardBody).toMatchObject({
      ok: true,
      goal: {
        id: goal.id,
        amountTotalKobo: 200_000,
      },
      metrics: {
        remainingObligationKobo: 120_000,
        goalSavedKobo: 80_000,
        estimatedBalanceKobo: 80_000,
      },
    });
  });

  it('deletes an owned transaction and drops it from dashboard totals', async () => {
    const { token } = await createAuthedUser();
    const goal = (
      await authed('post', '/goals', token)
        .send({
          name: 'Rent',
          amountTotalKobo: 300_000,
          dueDate: '2026-11-01T00:00:00.000Z',
        })
        .expect(201)
    ).body as GoalBody;
    const tx = (
      await authed('post', '/transactions', token)
        .send({
          direction: 'in',
          amountKobo: 40_000,
          occurredAt: '2026-01-20T00:00:00.000Z',
          goalId: goal.id,
        })
        .expect(201)
    ).body as TransactionBody;

    await authed('delete', `/transactions/${tx.id}`, token)
      .expect(200)
      .expect({ ok: true });

    const dashboard = await authed('get', '/dashboard/stability', token).expect(
      200,
    );
    expect(dashboard.body as DashboardBody).toMatchObject({
      ok: true,
      metrics: {
        goalSavedKobo: 0,
        estimatedBalanceKobo: 0,
        remainingObligationKobo: 300_000,
      },
    });
  });

  it('filters listed transactions by from/to query bounds over HTTP', async () => {
    const { token } = await createAuthedUser();

    await authed('post', '/transactions', token)
      .send({
        direction: 'in',
        amountKobo: 1_000,
        occurredAt: '2026-01-01T00:00:00.000Z',
        note: 'jan',
      })
      .expect(201);
    await authed('post', '/transactions', token)
      .send({
        direction: 'out',
        amountKobo: 2_000,
        occurredAt: '2026-02-15T00:00:00.000Z',
        note: 'feb',
      })
      .expect(201);
    await authed('post', '/transactions', token)
      .send({
        direction: 'in',
        amountKobo: 3_000,
        occurredAt: '2026-03-31T00:00:00.000Z',
        note: 'mar',
      })
      .expect(201);

    const bounded = await authed('get', '/transactions', token)
      .query({
        from: '2026-02-01T00:00:00.000Z',
        to: '2026-02-28T23:59:59.000Z',
      })
      .expect(200);
    expect(bounded.body as TransactionBody[]).toEqual([
      expect.objectContaining({ amountKobo: 2_000, note: 'feb' }),
    ]);

    await authed('get', '/transactions', token)
      .query({ from: 'not-a-date' })
      .expect(400);

    const fromOnly = await authed('get', '/transactions', token)
      .query({ from: '2026-02-01T00:00:00.000Z' })
      .expect(200);
    expect((fromOnly.body as TransactionBody[]).map((row) => row.note)).toEqual(
      ['mar', 'feb'],
    );

    const toOnly = await authed('get', '/transactions', token)
      .query({ to: '2026-02-01T00:00:00.000Z' })
      .expect(200);
    expect((toOnly.body as TransactionBody[]).map((row) => row.note)).toEqual([
      'jan',
    ]);
  });

  it('previews and idempotently imports selected CSV rows for one user', async () => {
    const owner = await createAuthedUser();
    const other = await createAuthedUser();
    const goal = (
      await authed('post', '/goals', owner.token)
        .send({
          name: 'Rent',
          amountTotalKobo: 500_000,
          dueDate: '2027-01-01T00:00:00.000Z',
        })
        .expect(201)
    ).body as GoalBody;
    const csv = [
      'description,type,amount,date',
      'Salary,credit,"NGN 2,500.50",2026-09-01',
      'Salary,credit,"NGN 2,500.50",2026-09-01',
      'Broken,transfer,0,09/02/2026',
    ].join('\n');

    const preview = await authed(
      'post',
      '/transactions/import/preview',
      owner.token,
    )
      .send({ csv, goalId: goal.id })
      .expect(201);
    expect(preview.body).toMatchObject({
      readyCount: 2,
      duplicateCount: 0,
      invalidCount: 1,
      rows: [
        {
          rowNumber: 2,
          amountKobo: 250_050,
          direction: 'in',
          duplicate: false,
          error: null,
        },
        {
          rowNumber: 3,
          amountKobo: 250_050,
          direction: 'in',
          duplicate: false,
          error: null,
        },
        { rowNumber: 4, fingerprint: null, duplicate: false },
      ],
    });
    const previewBody = preview.body as TransactionImportPreview;
    expect(previewBody.rows[0].fingerprint).not.toBe(
      previewBody.rows[1].fingerprint,
    );

    await authed('post', '/transactions/import', owner.token)
      .send({ csv, rowNumbers: [2, 3], goalId: goal.id })
      .expect(201)
      .expect({ importedCount: 2, duplicateCount: 0 });
    await authed('post', '/transactions/import', owner.token)
      .send({ csv, rowNumbers: [2, 3], goalId: goal.id })
      .expect(201)
      .expect({ importedCount: 0, duplicateCount: 2 });

    const repeatedPreview = await authed(
      'post',
      '/transactions/import/preview',
      owner.token,
    )
      .send({ csv })
      .expect(201);
    expect(repeatedPreview.body).toMatchObject({
      readyCount: 0,
      duplicateCount: 2,
      invalidCount: 1,
    });
    const ownerRows = await authed('get', '/transactions', owner.token).expect(
      200,
    );
    expect(ownerRows.body as TransactionBody[]).toHaveLength(2);
    expect(
      (ownerRows.body as TransactionBody[]).every(
        (transaction) => transaction.goalId === goal.id,
      ),
    ).toBe(true);

    const otherPreview = await authed(
      'post',
      '/transactions/import/preview',
      other.token,
    )
      .send({ csv })
      .expect(201);
    expect(otherPreview.body).toMatchObject({
      readyCount: 2,
      duplicateCount: 0,
    });
    await authed('post', '/transactions/import', other.token)
      .send({ csv, rowNumbers: [2], goalId: goal.id })
      .expect(404);
  });

  it('accepts the maximum multibyte CSV contract size and rejects one character more', async () => {
    const { token } = await createAuthedUser();
    const prefix = [
      'date,description,amount,type,ignored',
      '2026-09-01,Salary,1000,income,',
    ].join('\n');
    const maximumCsv = `${prefix}${'é'.repeat(200_000 - prefix.length)}`;

    expect(maximumCsv.length).toBe(200_000);
    expect(
      Buffer.byteLength(JSON.stringify({ csv: maximumCsv }), 'utf8'),
    ).toBeGreaterThan(256 * 1024);
    await authed('post', '/transactions/import/preview', token)
      .send({ csv: maximumCsv })
      .expect(201)
      .expect((response) => {
        expect(response.body).toMatchObject({
          readyCount: 1,
          duplicateCount: 0,
          invalidCount: 0,
        });
      });

    await authed('post', '/transactions/import/preview', token)
      .send({ csv: `${maximumCsv}x` })
      .expect(400);
  });

  it('unlinks a transaction from its goal over HTTP and drops it from goal saved totals', async () => {
    const { token } = await createAuthedUser();
    const goal = (
      await authed('post', '/goals', token)
        .send({
          name: 'Rent',
          amountTotalKobo: 300_000,
          dueDate: '2026-11-01T00:00:00.000Z',
        })
        .expect(201)
    ).body as GoalBody;

    const linked = (
      await authed('post', '/transactions', token)
        .send({
          direction: 'in',
          amountKobo: 80_000,
          occurredAt: '2026-01-20T00:00:00.000Z',
          goalId: goal.id,
        })
        .expect(201)
    ).body as TransactionBody;
    await authed('post', '/transactions', token)
      .send({
        direction: 'in',
        amountKobo: 20_000,
        occurredAt: '2026-01-21T00:00:00.000Z',
      })
      .expect(201);

    const beforeUnlink = await authed(
      'get',
      '/dashboard/stability',
      token,
    ).expect(200);
    expect(beforeUnlink.body as DashboardBody).toMatchObject({
      ok: true,
      metrics: {
        goalSavedKobo: 80_000,
        estimatedBalanceKobo: 100_000,
        remainingObligationKobo: 220_000,
      },
    });

    await authed('patch', `/transactions/${linked.id}`, token)
      .send({ goalId: null })
      .expect(200)
      .expect((response) => {
        expect(response.body as TransactionBody).toMatchObject({
          id: linked.id,
          goalId: null,
          amountKobo: 80_000,
        });
      });

    const afterUnlink = await authed(
      'get',
      '/dashboard/stability',
      token,
    ).expect(200);
    expect(afterUnlink.body as DashboardBody).toMatchObject({
      ok: true,
      metrics: {
        goalSavedKobo: 0,
        estimatedBalanceKobo: 100_000,
        remainingObligationKobo: 300_000,
      },
    });
  });

  it('keeps replaced-goal savings out of the new dashboard and restores them on reactivation', async () => {
    const { token } = await createAuthedUser();

    const first = (
      await authed('post', '/goals', token)
        .send({
          name: 'First',
          amountTotalKobo: 300_000,
          dueDate: '2026-11-01T00:00:00.000Z',
        })
        .expect(201)
    ).body as GoalBody;

    await authed('post', '/transactions', token)
      .send({
        direction: 'in',
        amountKobo: 80_000,
        occurredAt: '2026-01-20T00:00:00.000Z',
        goalId: first.id,
      })
      .expect(201);

    const second = (
      await authed('post', '/goals', token)
        .send({
          name: 'Second',
          amountTotalKobo: 200_000,
          dueDate: '2026-12-01T00:00:00.000Z',
        })
        .expect(201)
    ).body as GoalBody;

    const afterReplacement = await authed(
      'get',
      '/dashboard/stability',
      token,
    ).expect(200);
    expect(afterReplacement.body as DashboardBody).toMatchObject({
      ok: true,
      goal: {
        id: second.id,
        amountTotalKobo: 200_000,
      },
      metrics: {
        goalSavedKobo: 0,
        estimatedBalanceKobo: 80_000,
        remainingObligationKobo: 200_000,
        safeToSpendKobo: 0,
      },
    });

    const linkedToInactive = (
      await authed('post', '/transactions', token)
        .send({
          direction: 'in',
          amountKobo: 20_000,
          occurredAt: '2026-01-21T00:00:00.000Z',
          goalId: first.id,
        })
        .expect(201)
    ).body as TransactionBody;
    expect(linkedToInactive).toMatchObject({
      goalId: first.id,
      amountKobo: 20_000,
    });

    const afterInactiveLink = await authed(
      'get',
      '/dashboard/stability',
      token,
    ).expect(200);
    expect(afterInactiveLink.body as DashboardBody).toMatchObject({
      ok: true,
      goal: { id: second.id },
      metrics: {
        goalSavedKobo: 0,
        estimatedBalanceKobo: 100_000,
        remainingObligationKobo: 200_000,
      },
    });

    await authed('patch', `/goals/${first.id}`, token)
      .send({ isActive: true })
      .expect(200);

    const afterReactivate = await authed(
      'get',
      '/dashboard/stability',
      token,
    ).expect(200);
    expect(afterReactivate.body as DashboardBody).toMatchObject({
      ok: true,
      goal: {
        id: first.id,
        amountTotalKobo: 300_000,
      },
      metrics: {
        goalSavedKobo: 100_000,
        estimatedBalanceKobo: 100_000,
        remainingObligationKobo: 200_000,
      },
    });
  });

  it('clears the active goal and dashboard after the only goal is deactivated', async () => {
    const { token } = await createAuthedUser();
    const goal = (
      await authed('post', '/goals', token)
        .send({
          name: 'Rent',
          amountTotalKobo: 300_000,
          dueDate: '2026-11-01T00:00:00.000Z',
        })
        .expect(201)
    ).body as GoalBody;

    await authed('patch', `/goals/${goal.id}`, token)
      .send({ isActive: false })
      .expect(200)
      .expect((response) => {
        expect(response.body as GoalBody).toMatchObject({
          id: goal.id,
          isActive: false,
        });
      });

    await authed('get', '/goals/active', token).expect(404);
    const dashboard = await authed('get', '/dashboard/stability', token).expect(
      200,
    );
    expect(dashboard.body).toMatchObject({
      ok: true,
      goal: null,
      metrics: { goalSavedKobo: 0, remainingObligationKobo: 0 },
    });
  });

  it('rejects moving an owned transaction onto another user goal over HTTP', async () => {
    const owner = await createAuthedUser();
    const other = await createAuthedUser();

    const ownerGoal = (
      await authed('post', '/goals', owner.token)
        .send({
          name: 'Owner goal',
          amountTotalKobo: 400_000,
          dueDate: '2026-09-01T00:00:00.000Z',
        })
        .expect(201)
    ).body as GoalBody;
    const otherGoal = (
      await authed('post', '/goals', other.token)
        .send({
          name: 'Other goal',
          amountTotalKobo: 50_000,
          dueDate: '2026-10-01T00:00:00.000Z',
        })
        .expect(201)
    ).body as GoalBody;

    const ownerTx = (
      await authed('post', '/transactions', owner.token)
        .send({
          direction: 'in',
          amountKobo: 80_000,
          occurredAt: '2026-01-10T00:00:00.000Z',
          goalId: ownerGoal.id,
        })
        .expect(201)
    ).body as TransactionBody;

    await authed('patch', `/transactions/${ownerTx.id}`, owner.token)
      .send({ goalId: otherGoal.id })
      .expect(404);

    const ownerList = await authed('get', '/transactions', owner.token).expect(
      200,
    );
    expect(ownerList.body as TransactionBody[]).toEqual([
      expect.objectContaining({
        id: ownerTx.id,
        goalId: ownerGoal.id,
        amountKobo: 80_000,
      }),
    ]);

    const ownerDashboard = await authed(
      'get',
      '/dashboard/stability',
      owner.token,
    ).expect(200);
    expect(ownerDashboard.body as DashboardBody).toMatchObject({
      ok: true,
      goal: { id: ownerGoal.id },
      metrics: {
        goalSavedKobo: 80_000,
        estimatedBalanceKobo: 80_000,
      },
    });

    const otherDashboard = await authed(
      'get',
      '/dashboard/stability',
      other.token,
    ).expect(200);
    expect(otherDashboard.body as DashboardBody).toMatchObject({
      ok: true,
      goal: { id: otherGoal.id },
      metrics: {
        goalSavedKobo: 0,
        estimatedBalanceKobo: 0,
      },
    });
  });

  it('inverts dashboard totals when a linked inflow is flipped to an outflow', async () => {
    const { token } = await createAuthedUser();
    const goal = (
      await authed('post', '/goals', token)
        .send({
          name: 'Rent',
          amountTotalKobo: 300_000,
          dueDate: '2026-11-01T00:00:00.000Z',
        })
        .expect(201)
    ).body as GoalBody;

    const tx = (
      await authed('post', '/transactions', token)
        .send({
          direction: 'in',
          amountKobo: 80_000,
          occurredAt: '2026-01-20T00:00:00.000Z',
          goalId: goal.id,
        })
        .expect(201)
    ).body as TransactionBody;

    const before = await authed('get', '/dashboard/stability', token).expect(
      200,
    );
    expect(before.body as DashboardBody).toMatchObject({
      ok: true,
      metrics: {
        goalSavedKobo: 80_000,
        estimatedBalanceKobo: 80_000,
        remainingObligationKobo: 220_000,
      },
    });

    await authed('patch', `/transactions/${tx.id}`, token)
      .send({ direction: 'out' })
      .expect(200)
      .expect((response) => {
        expect(response.body as TransactionBody).toMatchObject({
          id: tx.id,
          direction: 'out',
          amountKobo: 80_000,
          goalId: goal.id,
        });
      });

    const after = await authed('get', '/dashboard/stability', token).expect(
      200,
    );
    expect(after.body as DashboardBody).toMatchObject({
      ok: true,
      metrics: {
        goalSavedKobo: -80_000,
        estimatedBalanceKobo: -80_000,
        remainingObligationKobo: 300_000,
        safeToSpendKobo: 0,
      },
    });
  });

  it('moves replaced-goal savings onto the new active goal when the transaction is relinked', async () => {
    const { token } = await createAuthedUser();

    const first = (
      await authed('post', '/goals', token)
        .send({
          name: 'First',
          amountTotalKobo: 300_000,
          dueDate: '2026-11-01T00:00:00.000Z',
        })
        .expect(201)
    ).body as GoalBody;

    const tagged = (
      await authed('post', '/transactions', token)
        .send({
          direction: 'in',
          amountKobo: 80_000,
          occurredAt: '2026-01-20T00:00:00.000Z',
          goalId: first.id,
        })
        .expect(201)
    ).body as TransactionBody;

    const second = (
      await authed('post', '/goals', token)
        .send({
          name: 'Second',
          amountTotalKobo: 200_000,
          dueDate: '2026-12-01T00:00:00.000Z',
        })
        .expect(201)
    ).body as GoalBody;

    const beforeRelink = await authed(
      'get',
      '/dashboard/stability',
      token,
    ).expect(200);
    expect(beforeRelink.body as DashboardBody).toMatchObject({
      ok: true,
      goal: { id: second.id },
      metrics: {
        goalSavedKobo: 0,
        estimatedBalanceKobo: 80_000,
        remainingObligationKobo: 200_000,
      },
    });

    await authed('patch', `/transactions/${tagged.id}`, token)
      .send({ goalId: second.id })
      .expect(200)
      .expect((response) => {
        expect(response.body as TransactionBody).toMatchObject({
          id: tagged.id,
          goalId: second.id,
          amountKobo: 80_000,
        });
      });

    const afterRelink = await authed(
      'get',
      '/dashboard/stability',
      token,
    ).expect(200);
    expect(afterRelink.body as DashboardBody).toMatchObject({
      ok: true,
      goal: { id: second.id },
      metrics: {
        goalSavedKobo: 80_000,
        estimatedBalanceKobo: 80_000,
        remainingObligationKobo: 120_000,
      },
    });
  });
});
