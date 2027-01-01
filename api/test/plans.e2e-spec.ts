import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as jwt from 'jsonwebtoken';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { addUtcDays } from '../src/plans/dates';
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
      prisma.planPaymentMatch.deleteMany(),
      prisma.planMatchSkip.deleteMany(),
      prisma.planEntry.deleteMany(),
      prisma.plan.deleteMany(),
      prisma.authEvent.deleteMany(),
      prisma.notificationJob.deleteMany(),
      prisma.otpCode.deleteMany(),
      prisma.transaction.deleteMany(),
      prisma.cashAccount.deleteMany(),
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

  it('reserves saved commitments in spend guidance and matches a recorded payment once', async () => {
    const owner = await createAuthedUser();
    const today = new Date().toISOString().slice(0, 10);
    await authed('post', '/goals', owner.token)
      .send({
        name: 'School fees',
        amountTotalKobo: 9_000_000,
        dueDate: '2027-02-08T00:00:00.000Z',
      })
      .expect(201);
    await authed('post', '/balances', owner.token)
      .send({
        name: 'Bank',
        openingKobo: 24_000_000,
        openingOn: today,
        closingKobo: 24_000_000,
        checkedOn: today,
        currency: 'NGN',
        coverage: 'complete',
      })
      .expect(201);
    const balances = await authed('get', '/balances', owner.token).expect(200);
    const accountId = (balances.body as { accounts: { id: string }[] })
      .accounts[0].id;

    await authed('post', '/plan/entries', owner.token)
      .send({
        kind: 'essential',
        name: 'Essentials',
        amountKobo: 7_000_000,
        dueOn: today,
        cadence: 'one_off',
      })
      .expect(201);
    const loan = await authed('post', '/plan/entries', owner.token)
      .send({
        kind: 'repayment',
        name: 'Loan',
        amountKobo: 5_000_000,
        dueOn: today,
        cadence: 'one_off',
      })
      .expect(201);

    const before = await authed(
      'get',
      '/dashboard/stability',
      owner.token,
    ).expect(200);
    expect(
      (before.body as { metrics: { safeToSpendKobo: number } }).metrics
        .safeToSpendKobo,
    ).toBe(3_000_000);

    await authed('post', '/transactions', owner.token)
      .send({
        amountKobo: 5_000_000,
        direction: 'out',
        occurredAt: `${today}T12:00:00.000Z`,
        note: 'Loan',
        cashAccountId: accountId,
      })
      .expect(201);
    await authed('post', '/balances', owner.token)
      .send({
        id: accountId,
        name: 'Bank',
        openingKobo: 24_000_000,
        openingOn: today,
        closingKobo: 19_000_000,
        checkedOn: today,
        currency: 'NGN',
        coverage: 'complete',
      })
      .expect(201);

    const plan = await authed('get', '/plan', owner.token).expect(200);
    const planBody = plan.body as {
      matches: Array<{ planEntryId: string }>;
      occurrences: Array<{ name: string }>;
      gapChange: { explanation: string } | null;
    };
    expect(planBody.matches).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          planEntryId: (loan.body as { id: string }).id,
        }),
      ]),
    );
    expect(planBody.occurrences.map((item) => item.name)).toEqual([
      'Essentials',
    ]);
    expect(planBody.gapChange?.explanation).toMatch(/Loan/);

    const after = await authed(
      'get',
      '/dashboard/stability',
      owner.token,
    ).expect(200);
    expect(
      (after.body as { metrics: { safeToSpendKobo: number } }).metrics
        .safeToSpendKobo,
    ).toBe(3_000_000);
  });

  it('keeps a commitment reserved when the matching payment is dated after today', async () => {
    const owner = await createAuthedUser();
    const today = new Date().toISOString().slice(0, 10);
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    await authed('post', '/goals', owner.token)
      .send({
        name: 'School fees',
        amountTotalKobo: 9_000_000,
        dueDate: '2027-02-08T00:00:00.000Z',
      })
      .expect(201);
    await authed('post', '/balances', owner.token)
      .send({
        name: 'Bank',
        openingKobo: 24_000_000,
        openingOn: today,
        closingKobo: 24_000_000,
        checkedOn: today,
        currency: 'NGN',
        coverage: 'complete',
      })
      .expect(201);
    const balances = await authed('get', '/balances', owner.token).expect(200);
    const accountId = (balances.body as { accounts: { id: string }[] })
      .accounts[0].id;

    await authed('post', '/plan/entries', owner.token)
      .send({
        kind: 'essential',
        name: 'Essentials',
        amountKobo: 7_000_000,
        dueOn: today,
        cadence: 'one_off',
      })
      .expect(201);
    await authed('post', '/plan/entries', owner.token)
      .send({
        kind: 'repayment',
        name: 'Loan',
        amountKobo: 5_000_000,
        dueOn: today,
        cadence: 'one_off',
      })
      .expect(201);
    await authed('post', '/transactions', owner.token)
      .send({
        amountKobo: 5_000_000,
        direction: 'out',
        occurredAt: `${tomorrow}T12:00:00.000Z`,
        note: 'Loan',
        cashAccountId: accountId,
      })
      .expect(201);

    const spendable = await authed(
      'get',
      '/dashboard/stability',
      owner.token,
    ).expect(200);
    expect(
      (spendable.body as { metrics: { safeToSpendKobo: number } }).metrics
        .safeToSpendKobo,
    ).toBe(3_000_000);
    const plan = await authed('get', '/plan', owner.token).expect(200);
    expect((plan.body as { matches: unknown[] }).matches).toEqual([]);
  });

  it('keeps the next biweekly cycle reserved after a late payment for the previous one', async () => {
    const owner = await createAuthedUser();
    const today = new Date().toISOString().slice(0, 10);
    const previousDue = addUtcDays(today, -14);
    const latePaymentOn = addUtcDays(today, -7);
    await authed('post', '/goals', owner.token)
      .send({
        name: 'School fees',
        amountTotalKobo: 9_000_000,
        dueDate: '2027-02-08T00:00:00.000Z',
      })
      .expect(201);
    await authed('post', '/balances', owner.token)
      .send({
        name: 'Bank',
        openingKobo: 24_000_000,
        openingOn: previousDue,
        closingKobo: 24_000_000,
        checkedOn: today,
        currency: 'NGN',
        coverage: 'complete',
      })
      .expect(201);
    const balances = await authed('get', '/balances', owner.token).expect(200);
    const accountId = (balances.body as { accounts: { id: string }[] })
      .accounts[0].id;

    const loan = await authed('post', '/plan/entries', owner.token)
      .send({
        kind: 'repayment',
        name: 'Loan',
        amountKobo: 5_000_000,
        dueOn: previousDue,
        startsOn: previousDue,
        endsOn: today,
        cadence: 'biweekly',
      })
      .expect(201);
    const payment = await authed('post', '/transactions', owner.token)
      .send({
        amountKobo: 5_000_000,
        direction: 'out',
        occurredAt: `${latePaymentOn}T12:00:00.000Z`,
        note: 'Loan',
        cashAccountId: accountId,
      })
      .expect(201);
    await authed('post', '/balances', owner.token)
      .send({
        id: accountId,
        name: 'Bank',
        openingKobo: 24_000_000,
        openingOn: previousDue,
        closingKobo: 19_000_000,
        checkedOn: today,
        currency: 'NGN',
        coverage: 'complete',
      })
      .expect(201);
    const previousMatch = await prisma.planPaymentMatch.create({
      data: {
        userId: owner.user.id,
        transactionId: (payment.body as { id: string }).id,
        planEntryId: (loan.body as { id: string }).id,
        occurrenceOn: new Date(`${previousDue}T00:00:00.000Z`),
        source: 'auto',
      },
    });

    const spendable = await authed(
      'get',
      '/dashboard/stability',
      owner.token,
    ).expect(200);
    expect(
      (spendable.body as { metrics: { safeToSpendKobo: number } }).metrics
        .safeToSpendKobo,
    ).toBe(5_000_000);
    const plan = await authed('get', '/plan', owner.token).expect(200);
    expect(
      (plan.body as { matches: Array<{ occurrenceOn: string }> }).matches,
    ).toEqual([expect.objectContaining({ occurrenceOn: previousDue })]);

    await authed(
      'delete',
      '/plan/matches/' + previousMatch.id,
      owner.token,
    ).expect(200);
    const unlinked = await authed('get', '/plan', owner.token).expect(200);
    const nextPair = {
      transactionId: previousMatch.transactionId,
      planEntryId: previousMatch.planEntryId,
      occurrenceOn: today,
    };
    expect(unlinked.body).toMatchObject({
      matches: [],
      matchSuggestions: [nextPair],
    });
    const reserved = await authed(
      'get',
      '/dashboard/stability',
      owner.token,
    ).expect(200);
    expect(reserved.body).toMatchObject({ metrics: { safeToSpendKobo: 0 } });
    await authed('post', '/plan/matches', owner.token)
      .send(nextPair)
      .expect(201);
    const confirmed = await authed('get', '/plan', owner.token).expect(200);
    expect(confirmed.body).toMatchObject({
      matches: [{ ...nextPair, source: 'manual' }],
      matchSuggestions: [],
    });
  });

  it('keeps a bill reserved until posting and restores it after editing either side of a match', async () => {
    const { token } = await createAuthedUser();
    const today = new Date().toISOString().slice(0, 10);
    const day = (offset: number) => addUtcDays(today, offset);
    await authed('post', '/goals', token)
      .send({
        name: 'Rent',
        amountTotalKobo: 9_000_000,
        dueDate: day(45) + 'T12:00:00Z',
      })
      .expect(201);
    const bank = {
      name: 'Current',
      currency: 'NGN',
      openingOn: day(-5),
      openingKobo: 24_000_000,
      closingKobo: 24_000_000,
      checkedOn: today,
      coverage: 'complete',
    };
    await authed('post', '/balances', token).send(bank).expect(201);
    const id = (
      (await authed('get', '/balances', token).expect(200)).body as {
        accounts: { id: string }[];
      }
    ).accounts[0].id;
    const check = async (closingKobo: number) => {
      await authed('post', '/balances', token)
        .send({ ...bank, id, closingKobo })
        .expect(201);
    };
    const verify = async (safeToSpendKobo: number, matches: number) => {
      // The app refreshes both resources together on focus.
      const [dashboard, plan] = await Promise.all([
        authed('get', '/dashboard/stability', token).expect(200),
        authed('get', '/plan', token).expect(200),
      ]);
      expect(dashboard.body).toMatchObject({
        balanceIssues: [],
        metrics: { safeToSpendKobo },
      });
      expect((plan.body as { matches: unknown[] }).matches).toHaveLength(
        matches,
      );
      return plan.body as { matches: { id: string }[] };
    };
    const bill = await authed('post', '/plan/entries', token)
      .send({
        name: 'Loan',
        kind: 'repayment',
        amountKobo: 5_000_000,
        dueOn: day(1),
        cadence: 'one_off',
      })
      .expect(201);
    const planEntryId = (bill.body as { id: string }).id;
    const tx = await authed('post', '/transactions', token)
      .send({
        direction: 'out',
        amountKobo: 5_000_000,
        occurredAt: day(1) + 'T00:00:00Z',
        cashAccountId: id,
      })
      .expect(201);
    const transactionId = (tx.body as { id: string }).id;
    await verify(10_000_000, 0);
    const pair = { transactionId, planEntryId, occurrenceOn: day(1) };
    await authed('post', '/plan/matches', token).send(pair).expect(400);
    await authed('patch', '/transactions/' + transactionId, token)
      .send({ occurredAt: today + 'T00:00:00Z' })
      .expect(200);
    await check(19_000_000);
    const posted = await verify(10_000_000, 1);
    await authed('patch', '/plan/entries/' + planEntryId, token)
      .send({ dueOn: day(2), amountKobo: 4_000_000 })
      .expect(200);
    const rescheduled = await verify(10_000_000, 1);
    expect(rescheduled.matches).toMatchObject([
      { id: posted.matches[0].id, transactionId, occurrenceOn: day(2) },
    ]);
    await authed('patch', '/plan/entries/' + planEntryId, token)
      .send({ dueOn: day(1), amountKobo: 5_000_000 })
      .expect(200);
    await verify(10_000_000, 1);
    await authed('patch', '/transactions/' + transactionId, token)
      .send({ amountKobo: 1_000_000 })
      .expect(200);
    await check(23_000_000);
    await verify(9_000_000, 0);
    await authed('post', '/plan/matches', token).send(pair).expect(400);
    await authed('patch', '/plan/entries/' + planEntryId, token)
      .send({ amountKobo: 1_000_000 })
      .expect(200);
    await verify(14_000_000, 1);
    await authed('patch', '/plan/entries/' + planEntryId, token)
      .send({ amountKobo: 5_000_000 })
      .expect(200);
    await verify(9_000_000, 0);
    await authed('post', '/plan/entries', token)
      .send({
        name: 'Transport',
        kind: 'essential',
        amountKobo: 2_000_000,
        dueOn: day(-1),
        startsOn: day(-1),
        endsOn: day(-1),
        cadence: 'monthly',
      })
      .expect(201);
    await verify(7_000_000, 0);
    await authed('post', '/transactions', token)
      .send({
        direction: 'out',
        amountKobo: 2_000_000,
        occurredAt: today + 'T12:00:00Z',
        cashAccountId: id,
      })
      .expect(201);
    await check(21_000_000);
    await verify(7_000_000, 1);
  });
});
