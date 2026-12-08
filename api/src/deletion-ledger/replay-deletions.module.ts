import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AccountService } from '../account/account.service';
import { envSchema } from '../config/env.schema';
import { NotificationQueueService } from '../notifications/notification-queue.service';
import { PrismaModule } from '../prisma/prisma.module';
import { DeletionLedgerModule } from './deletion-ledger.module';

/**
 * Just enough of the API to run the account deletion path offline: no HTTP
 * server, schedulers, or notification consumer.
 */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validationSchema: envSchema }),
    PrismaModule,
    DeletionLedgerModule,
  ],
  providers: [NotificationQueueService, AccountService],
})
export class ReplayDeletionsModule {}
