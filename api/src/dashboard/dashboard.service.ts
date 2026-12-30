import { Prisma } from '@prisma/client';
import { readLedger } from '../balances/ledger';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PlanCashService } from '../plans/plan-cash.service';
import { computeStability } from './engine';
import type { DashboardStabilityResponse } from '../contracts/generated/types.gen';

const noGoalMetrics = (
  estimatedBalanceKobo: number,
  reservedCommitmentKobo: number,
  paused: boolean,
) => {
  const safeToSpendKobo = paused
    ? 0
    : Math.max(0, estimatedBalanceKobo - reservedCommitmentKobo);
  const uncovered = Math.max(0, reservedCommitmentKobo - estimatedBalanceKobo);
  const status = uncovered > 0 ? ('critical' as const) : ('stable' as const);
  return {
    daysRemaining: 0,
    remainingObligationKobo: 0,
    readinessPct: 0,
    paceRequiredMonthlyKobo: 0,
    safeToSpendKobo,
    cashShortfallKobo: 0,
    stabilityScore: uncovered > 0 ? 20 : 80,
    status,
    goalSavedKobo: 0,
    estimatedBalanceKobo,
  };
};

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
    try {
      return await this.readSnapshot(userId, today);
    } catch (error) {
      // Plan and dashboard reads can reconcile the same payment concurrently.
      // PostgreSQL rolls the losing transaction back. Read once more with a
      // fresh snapshot so it sees the winning match and the original as-of day.
      if (
        !(error instanceof Prisma.PrismaClientKnownRequestError) ||
        error.code !== 'P2034'
      )
        throw error;
      return this.readSnapshot(userId, today);
    }
  }

  private readSnapshot(
    userId: string,
    today: Date,
  ): Promise<DashboardStabilityResponse> {
    return this.prisma.$transaction(
      async (db) => {
        const goal = await db.goal.findFirst({
          where: { userId, isActive: true },
          orderBy: { createdAt: 'desc' },
        });

        const { sheet, goalSavedKobo } = await readLedger(
          db,
          userId,
          today,
          goal?.id,
        );
        const estimatedBalanceKobo = sheet.totalKobo;
        const plan = await this.planCash.snapshot(
          userId,
          today,
          goal ? goal.dueDate.toISOString().slice(0, 10) : null,
          db,
        );

        if (!goal) {
          return {
            ok: true as const,
            balanceIssues: sheet.issues,
            checkedThrough: sheet.issues.length ? null : sheet.asOf,
            unassignedKobo: Math.max(0, estimatedBalanceKobo),
            goal: null,
            metrics: noGoalMetrics(
              estimatedBalanceKobo,
              plan.reservedCommitmentKobo,
              sheet.issues.length > 0,
            ),
          };
        }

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
