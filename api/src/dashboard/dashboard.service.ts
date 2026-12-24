import { readLedger } from '../balances/ledger';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PlanCashService } from '../plans/plan-cash.service';
import { computeStability } from './engine';
import type { DashboardStabilityResponse } from '../contracts/generated/types.gen';

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly planCash: PlanCashService,
  ) {}

  async getStability(
    userId: string,
    today = new Date(),
  ): Promise<DashboardStabilityResponse> {
    return this.prisma.$transaction(
      async (db) => {
        const goal = await db.goal.findFirst({
          where: { userId, isActive: true },
          orderBy: { createdAt: 'desc' },
        });

        if (!goal)
          return { ok: false as const, message: 'No active goal found' };

        const { sheet, goalSavedKobo } = await readLedger(
          db,
          userId,
          today,
          goal.id,
        );
        const estimatedBalanceKobo = sheet.totalKobo;
        const result = computeStability({
          goalTotalKobo: Number(goal.amountTotalKobo),
          goalSavedKobo,
          dueDate: goal.dueDate,
          today,
          estimatedBalanceKobo,
          monthlyIncomeKobo: goal.monthlyIncomeKobo
            ? Number(goal.monthlyIncomeKobo)
            : null,
        });
        const plan = await this.planCash.snapshot(
          userId,
          today,
          goal.dueDate.toISOString().slice(0, 10),
          db,
        );
        const safeToSpendKobo = Math.max(
          0,
          result.safeToSpendKobo - plan.reservedCommitmentKobo,
        );

        return {
          ok: true as const,
          balanceIssues: sheet.issues,
          checkedThrough: sheet.issues.length ? null : sheet.asOf,
          unassignedKobo: Math.max(
            0,
            estimatedBalanceKobo -
              (Number(goal.amountTotalKobo) - result.remainingObligationKobo),
          ),
          goal: {
            id: goal.id,
            name: goal.name,
            amountTotalKobo: Number(goal.amountTotalKobo),
            dueDate: goal.dueDate.toISOString(),
            monthlyIncomeKobo: goal.monthlyIncomeKobo
              ? Number(goal.monthlyIncomeKobo)
              : null,
          },
          metrics: {
            ...result,
            safeToSpendKobo: sheet.issues.length ? 0 : safeToSpendKobo,
            goalSavedKobo,
            estimatedBalanceKobo,
          },
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
}
