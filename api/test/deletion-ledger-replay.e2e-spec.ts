import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { readFileSync, rmSync } from 'node:fs';
import * as jwt from 'jsonwebtoken';
import request from 'supertest';
import { App } from 'supertest/types';
import { AccountService } from '../src/account/account.service';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import {
  DELETION_LEDGER,
  type DeletionLedger,
} from '../src/deletion-ledger/deletion-ledger';
import { replayDeletions } from '../src/deletion-ledger/replay-deletions';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Deletion ledger and restore replay (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const ledgerPath = process.env.DELETION_LEDGER_PATH as string;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    rmSync(ledgerPath, { force: true });
    await cleanDatabase();
  });
  afterEach(async () => cleanDatabase());
  afterAll(async () => {
    rmSync(ledgerPath, { force: true });
    await app.close();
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

  it('records a deletion without personal data and re-applies it after a restore', async () => {
    const backupTakenAt = new Date();
    const user = await prisma.user.create({
      data: { phone: '+2348010222333', displayName: 'Restore Drill' },
    });
    await prisma.goal.create({
      data: {
        userId: user.id,
        name: 'Rent',
        amountTotalKobo: 100_000n,
        dueDate: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
      },
    });
    // What a backup taken now would contain.
    const snapshot = {
      user: await prisma.user.findUniqueOrThrow({ where: { id: user.id } }),
      goals: await prisma.goal.findMany({ where: { userId: user.id } }),
    };
    const token = jwt.sign(
      { sub: user.id, phone: user.phone },
      process.env.JWT_SECRET as string,
    );

    const deleted = await request(app.getHttpServer())
      .delete('/account')
      .set({ Authorization: `Bearer ${token}` })
      .send({ confirmation: 'DELETE' })
      .expect(200);
    const { deletedAt } = deleted.body as { deletedAt: string };

    const ledgerText = readFileSync(ledgerPath, 'utf8');
    expect(
      ledgerText
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line) as unknown),
    ).toEqual([{ accountId: user.id, deletedAt }]);
    expect(ledgerText).not.toContain(user.phone);
    expect(ledgerText).not.toContain('Restore Drill');

    // Simulate restoring the backup: the deleted account comes back.
    await prisma.user.create({ data: snapshot.user });
    await prisma.goal.createMany({ data: snapshot.goals });

    const account = app.get(AccountService);
    const replay = () =>
      replayDeletions({
        since: backupTakenAt,
        ledger: app.get<DeletionLedger>(DELETION_LEDGER),
        replayDeletion: (accountId) => account.replayDeletion(accountId),
      });

    await expect(replay()).resolves.toEqual({
      considered: 1,
      deleted: 1,
      alreadyGone: 0,
      unreadable: 0,
    });
    await expect(prisma.user.count({ where: { id: user.id } })).resolves.toBe(
      0,
    );
    await expect(
      prisma.goal.count({ where: { userId: user.id } }),
    ).resolves.toBe(0);

    // Safe to run again, and replay never adds ledger entries.
    await expect(replay()).resolves.toMatchObject({
      deleted: 0,
      alreadyGone: 1,
    });
    expect(readFileSync(ledgerPath, 'utf8')).toBe(ledgerText);
  });

  it('ignores deletions recorded before the backup window', async () => {
    const ledger = app.get<DeletionLedger>(DELETION_LEDGER);
    const user = await prisma.user.create({
      data: { phone: '+2348010222444' },
    });
    await ledger.append({
      accountId: user.id,
      deletedAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
    });

    await expect(
      replayDeletions({
        since: new Date(),
        ledger,
        replayDeletion: (accountId) =>
          app.get(AccountService).replayDeletion(accountId),
      }),
    ).resolves.toMatchObject({ considered: 0, deleted: 0 });
    await expect(prisma.user.count({ where: { id: user.id } })).resolves.toBe(
      1,
    );
  });
});
