import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { PlanCashService } from './plan-cash.service';

@Module({
  imports: [PrismaModule],
  providers: [PlanCashService],
  exports: [PlanCashService],
})
export class PlanCashModule {}
