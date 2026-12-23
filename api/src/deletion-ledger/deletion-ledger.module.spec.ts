import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { resolve } from 'node:path';
import {
  DEFAULT_DELETION_LEDGER_PATH,
  DELETION_LEDGER,
  FileDeletionLedger,
} from './deletion-ledger';
import { DeletionLedgerModule } from './deletion-ledger.module';

describe('DeletionLedgerModule', () => {
  const ledgerFor = async (config: Record<string, string>) => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [() => config],
        }),
        DeletionLedgerModule,
      ],
    }).compile();
    return moduleRef.get<FileDeletionLedger>(DELETION_LEDGER);
  };

  it('opens the configured ledger file as an absolute path', async () => {
    const ledger = await ledgerFor({
      DELETION_LEDGER_PATH: 'tmp/ledger.jsonl',
    });
    expect(ledger).toBeInstanceOf(FileDeletionLedger);
    expect(ledger).toMatchObject({ path: resolve('tmp/ledger.jsonl') });
  });

  it('falls back to the default path', async () => {
    const configured = process.env.DELETION_LEDGER_PATH;
    delete process.env.DELETION_LEDGER_PATH;
    try {
      await expect(ledgerFor({})).resolves.toMatchObject({
        path: resolve(DEFAULT_DELETION_LEDGER_PATH),
      });
    } finally {
      if (configured !== undefined)
        process.env.DELETION_LEDGER_PATH = configured;
    }
  });
});
