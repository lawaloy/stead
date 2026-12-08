import { Module } from '@nestjs/common';
import { DeletionLedgerModule } from '../deletion-ledger/deletion-ledger.module';
import { DataRetentionScheduler } from './data-retention.scheduler';
import { DataRetentionService } from './data-retention.service';

@Module({
  imports: [DeletionLedgerModule],
  providers: [DataRetentionService, DataRetentionScheduler],
  exports: [DataRetentionService],
})
export class RetentionModule {}
