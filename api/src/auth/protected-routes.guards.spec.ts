import { GUARDS_METADATA } from '@nestjs/common/constants';
import { AccountController } from '../account/account.controller';
import { AlertsController } from '../alerts/alerts.controller';
import { DashboardController } from '../dashboard/dashboard.controller';
import { GoalsController } from '../goals/goals.controller';
import { PlansController } from '../plans/plans.controller';
import { NotificationsController } from '../notifications/notifications.controller';
import { TransactionsController } from '../transactions/transactions.controller';
import { AuthController } from './auth.controller';
import { JwtAuthGuard } from './jwt-auth.guard';
import { OperatorGuard } from './operator.guard';

function guardsFor(target: object): unknown[] {
  return (Reflect.getMetadata(GUARDS_METADATA, target) as unknown[]) ?? [];
}

function methodGuards(prototype: object, methodName: string): unknown[] {
  const descriptor = Object.getOwnPropertyDescriptor(prototype, methodName);
  if (!descriptor || typeof descriptor.value !== 'function') {
    return [];
  }
  return guardsFor(descriptor.value as object);
}

describe('protected route JwtAuthGuard wiring', () => {
  it('binds JwtAuthGuard on finance, account, alerts, and notifications controllers', () => {
    expect(guardsFor(GoalsController)).toEqual([JwtAuthGuard]);
    expect(guardsFor(TransactionsController)).toEqual([JwtAuthGuard]);
    expect(guardsFor(DashboardController)).toEqual([JwtAuthGuard]);
    expect(guardsFor(PlansController)).toEqual([JwtAuthGuard]);
    expect(guardsFor(AccountController)).toEqual([JwtAuthGuard]);
    expect(guardsFor(AlertsController)).toEqual([JwtAuthGuard]);
    expect(guardsFor(NotificationsController)).toEqual([
      JwtAuthGuard,
      OperatorGuard,
    ]);
  });

  it('guards auth inspection while leaving OTP, refresh, logout, and countries public', () => {
    expect(guardsFor(AuthController)).toEqual([]);
    expect(methodGuards(AuthController.prototype, 'requestOtp')).toEqual([]);
    expect(methodGuards(AuthController.prototype, 'verifyOtp')).toEqual([]);
    expect(methodGuards(AuthController.prototype, 'refreshSession')).toEqual(
      [],
    );
    expect(methodGuards(AuthController.prototype, 'logoutSession')).toEqual([]);
    expect(methodGuards(AuthController.prototype, 'getCountries')).toEqual([]);
    expect(methodGuards(AuthController.prototype, 'getInspection')).toEqual([
      JwtAuthGuard,
      OperatorGuard,
    ]);
  });
});
