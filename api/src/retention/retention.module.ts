import { Module } from '@nestjs/common';
import { DataRetentionScheduler } from './data-retention.scheduler';
import { DataRetentionService } from './data-retention.service';

@Module({
  providers: [DataRetentionService, DataRetentionScheduler],
  exports: [DataRetentionService],
})
export class RetentionModule {}
