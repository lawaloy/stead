import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import type { StringValue } from 'ms';
import { envSchema } from './config/env.schema';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { GoalsModule } from './goals/goals.module';
import { TransactionsModule } from './transactions/transactions.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { PlansModule } from './plans/plans.module';
import { AlertsModule } from './alerts/alerts.module';
import { AccountModule } from './account/account.module';
import { ObservabilityModule } from './observability/observability.module';
import { RetentionModule } from './retention/retention.module';
import { HealthModule } from './health/health.module';
import { ApiThrottleGuard } from './throttle/api-throttle.guard';

@Module({
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ApiThrottleGuard,
    },
  ],
  imports: [
    ObservabilityModule,
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: envSchema,
    }),
    PrismaModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: (config.get<string>('JWT_EXPIRES_IN') ||
            '15m') as StringValue,
        },
      }),
      inject: [ConfigService],
    }),
    AuthModule,
    GoalsModule,
    TransactionsModule,
    DashboardModule,
    PlansModule,
    AlertsModule,
    AccountModule,
    RetentionModule,
    HealthModule,
  ],
})
export class AppModule {}
