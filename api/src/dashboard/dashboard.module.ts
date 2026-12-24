import { BalancesController } from '../balances/balances.controller';
import { Module } from '@nestjs/common';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { PlanCashModule } from '../plans/plan-cash.module';

@Module({
  imports: [PrismaModule, AuthModule, PlanCashModule],
  controllers: [DashboardController, BalancesController],
  providers: [DashboardService],
  exports: [DashboardService],
})
export class DashboardModule {}
