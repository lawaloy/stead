import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { resolve } from 'node:path';
import {
  DEFAULT_DELETION_LEDGER_PATH,
  DELETION_LEDGER,
  FileDeletionLedger,
} from './deletion-ledger';

@Module({
  providers: [
    {
      provide: DELETION_LEDGER,
      useFactory: (config: ConfigService) =>
        new FileDeletionLedger(
          resolve(
            config.get<string>('DELETION_LEDGER_PATH') ||
              DEFAULT_DELETION_LEDGER_PATH,
          ),
        ),
      inject: [ConfigService],
    },
  ],
  exports: [DELETION_LEDGER],
})
export class DeletionLedgerModule {}
