import type { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { parseArgs } from 'node:util';
import { AccountService } from '../account/account.service';
import { createSteadLogger } from '../observability/stead-logger';
import { DELETION_LEDGER, type DeletionLedger } from './deletion-ledger';
import { replayDeletions } from './replay-deletions';
import { ReplayDeletionsModule } from './replay-deletions.module';

/**
 * After restoring a database backup, re-applies every account deletion
 * recorded since the backup was taken:
 *
 *   npm run deletions:replay -- --since <backup timestamp, ISO 8601>
 *
 * Uses DATABASE_URL and DELETION_LEDGER_PATH. Safe to run more than once.
 */
export async function runReplayCli(
  args: string[],
  createContext: () => Promise<INestApplicationContext> = () =>
    NestFactory.createApplicationContext(ReplayDeletionsModule, {
      logger: createSteadLogger(),
    }),
  write: (line: string) => void = (line) => process.stdout.write(line),
) {
  const { values } = parseArgs({
    args,
    options: { since: { type: 'string' } },
  });
  const since = new Date(values.since ?? '');
  if (!values.since || Number.isNaN(since.getTime())) {
    throw new Error('Pass --since <backup timestamp, ISO 8601>.');
  }
  const app = await createContext();
  try {
    const account = app.get(AccountService);
    const result = await replayDeletions({
      since,
      ledger: app.get<DeletionLedger>(DELETION_LEDGER),
      replayDeletion: (accountId) => account.replayDeletion(accountId),
    });
    write(`${JSON.stringify({ since: since.toISOString(), ...result })}\n`);
  } finally {
    await app.close();
  }
}

if (require.main === module) {
  runReplayCli(process.argv.slice(2)).catch((error: unknown) => {
    process.stderr.write(
      `${error instanceof Error ? error.message : String(error)}\n`,
    );
    process.exitCode = 1;
  });
}
