import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as jwt from 'jsonwebtoken';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/app.setup';
import { PrismaService } from './../src/prisma/prisma.service';
import {
  StatementPdfBusyException,
  StatementPdfPool,
} from './../src/transactions/statement-pdf';
import type { TransactionImportPreview } from './../src/contracts/generated/types.gen';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

type TransactionBody = {
  id: string;
  userId: string;
  goalId: string | null;
  amountKobo: number;
  direction: 'in' | 'out';
  occurredAt: string;
  note: string | null;
};

describe('Finance provisional debit/credit import (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.listen(0, '127.0.0.1');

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

  const pdfRoute = '/transactions/import/pdf';
  const fixture = (ext: string) =>
    join(__dirname, '../../mobile/.maestro/fixtures', 'statement.' + ext);

  async function authenticatedCustomer() {
    const user = await prisma.user.create({
      data: { phone: '+2348010111002' },
    });
    const auth =
      'Bearer ' +
      jwt.sign(
        { sub: user.id, phone: user.phone },
        process.env.JWT_SECRET as string,
      );
    return { user, auth };
  }

  it('requires authentication before reading a PDF', async () => {
    await request(app.getHttpServer())
      .post(pdfRoute)
      .attach('file', readFileSync(fixture('pdf')), 'statement.pdf')
      .expect(401);
  });

  it.each([
    ['invalid.pdf', Buffer.from('not a PDF'), 400],
    ['large.pdf', Buffer.alloc(4 * 1024 * 1024 + 1), 413],
  ] as const)('rejects %s', async (name, bytes, status) => {
    const { auth } = await authenticatedCustomer();
    await request(app.getHttpServer())
      .post(pdfRoute)
      .set('Authorization', auth)
      .attach('file', bytes, name)
      .expect(status);
  });

  it('answers 503 with Retry-After when every PDF reader is busy', async () => {
    const { auth } = await authenticatedCustomer();
    jest
      .spyOn(app.get(StatementPdfPool), 'extract')
      .mockRejectedValueOnce(new StatementPdfBusyException(2));
    await request(app.getHttpServer())
      .post(pdfRoute)
      .set('Authorization', auth)
      .attach('file', readFileSync(fixture('pdf')), 'statement.pdf')
      .expect(503)
      .expect('Retry-After', '2')
      .expect((response) => {
        expect(response.body).toMatchObject({
          message: 'Statement processing is busy. Please try again shortly.',
        });
      });
  });

  it('extracts a PDF without saving it, then deduplicates confirmed CSV and PDF rows for the customer', async () => {
    const server = app.getHttpServer();
    const { auth, user } = await authenticatedCustomer();
    const response = await request(server)
      .post(pdfRoute)
      .set('Authorization', auth)
      .attach('file', readFileSync(fixture('pdf')), 'statement.pdf')
      .expect(201);
    const extracted = response.body as { csv: string };
    expect(await prisma.transaction.count({ where: { userId: user.id } })).toBe(
      0,
    );
    const confirm = (csv: string, rowNumbers: number[]) =>
      request(server)
        .post('/transactions/import')
        .set('Authorization', auth)
        .send({ csv, rowNumbers })
        .expect(201);
    await confirm(readFileSync(fixture('csv'), 'utf8'), [2, 3]).expect({
      importedCount: 2,
      duplicateCount: 0,
    });
    await request(server)
      .post('/transactions/import/preview')
      .set('Authorization', auth)
      .send(extracted)
      .expect(201)
      .expect(({ body: preview }) => {
        expect(preview).toMatchObject({
          readyCount: 1,
          duplicateCount: 2,
          invalidCount: 0,
          rows: [
            {
              note: 'Statement salary',
              direction: 'in',
              amountKobo: 12_000_000,
              duplicate: true,
            },
            {
              note: 'Statement groceries',
              direction: 'out',
              amountKobo: 2_400_000,
              duplicate: true,
            },
            {
              note: 'Statement transport',
              direction: 'out',
              amountKobo: 1_200_000,
              duplicate: false,
            },
          ],
        });
      });
    await confirm(extracted.csv, [4]).expect({
      importedCount: 1,
      duplicateCount: 0,
    });
    await confirm(extracted.csv, [2, 3, 4]).expect({
      importedCount: 0,
      duplicateCount: 3,
    });
    expect(await prisma.transaction.count({ where: { userId: user.id } })).toBe(
      3,
    );
  });

  it('previews and idempotently imports provisional debit/credit CSV rows over HTTP', async () => {
    const user = await prisma.user.create({
      data: { phone: '+2348010111001' },
    });
    const token = jwt.sign(
      { sub: user.id, phone: user.phone },
      process.env.JWT_SECRET as string,
    );
    const goal = await prisma.goal.create({
      data: {
        userId: user.id,
        name: 'Rent',
        amountTotalKobo: 500_000n,
        dueDate: new Date('2027-01-01T00:00:00.000Z'),
      },
    });
    const csv = [
      'Value Date,Particulars,Debit,Credit',
      '01-09-2026,Salary,,"NGN 250,000.00"',
      '02-09-2026,Groceries,12500.50,',
      '03-09-2026,Ambiguous,100,200',
    ].join('\n');

    const preview = await request(app.getHttpServer())
      .post('/transactions/import/preview')
      .set('Authorization', `Bearer ${token}`)
      .send({ csv, goalId: goal.id })
      .expect(201);
    expect(preview.body).toMatchObject({
      readyCount: 2,
      duplicateCount: 0,
      invalidCount: 1,
      rows: [
        {
          rowNumber: 2,
          amountKobo: 25_000_000,
          direction: 'in',
          note: 'Salary',
          duplicate: false,
          error: null,
        },
        {
          rowNumber: 3,
          amountKobo: 1_250_050,
          direction: 'out',
          note: 'Groceries',
          duplicate: false,
          error: null,
        },
        {
          rowNumber: 4,
          fingerprint: null,
          duplicate: false,
        },
      ],
    });
    const previewBody = preview.body as TransactionImportPreview;
    expect(previewBody.rows[0].fingerprint).toMatch(/^[a-f0-9]{64}$/);
    expect(previewBody.rows[1].fingerprint).toMatch(/^[a-f0-9]{64}$/);
    expect(previewBody.rows[2].error).toContain(
      'Amount must be a positive naira value',
    );

    await request(app.getHttpServer())
      .post('/transactions/import')
      .set('Authorization', `Bearer ${token}`)
      .send({ csv, rowNumbers: [2, 3], goalId: goal.id })
      .expect(201)
      .expect({ importedCount: 2, duplicateCount: 0 });
    await request(app.getHttpServer())
      .post('/transactions/import')
      .set('Authorization', `Bearer ${token}`)
      .send({ csv, rowNumbers: [2, 3], goalId: goal.id })
      .expect(201)
      .expect({ importedCount: 0, duplicateCount: 2 });
    await request(app.getHttpServer())
      .post('/transactions/import')
      .set('Authorization', `Bearer ${token}`)
      .send({ csv, rowNumbers: [4], goalId: goal.id })
      .expect(400);

    const listed = await request(app.getHttpServer())
      .get('/transactions')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(listed.body as TransactionBody[]).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          userId: user.id,
          goalId: goal.id,
          direction: 'in',
          amountKobo: 25_000_000,
          note: 'Salary',
        }),
        expect.objectContaining({
          userId: user.id,
          goalId: goal.id,
          direction: 'out',
          amountKobo: 1_250_050,
          note: 'Groceries',
        }),
      ]),
    );
    expect(listed.body as TransactionBody[]).toHaveLength(2);
  });
});
