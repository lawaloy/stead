import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { computeStability } from './engine';
import type { DashboardStabilityResponse } from '../contracts/generated/types.gen';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getStability(
    userId: string,
    today = new Date(),
  ): Promise<DashboardStabilityResponse> {
    const goal = await this.prisma.goal.findFirst({
      where: { userId, isActive: true },
      orderBy: { createdAt: 'desc' },
    });

    if (!goal) return { ok: false as const, message: 'No active goal found' };

    // Mobile records calendar dates at noon UTC. Include all of today's
    // entries even on a morning refresh, but never count a future day's pay.
    const tomorrow = new Date(today);
    tomorrow.setUTCHours(24, 0, 0, 0);
    const transactions = await this.prisma.transaction.findMany({
      where: { userId, occurredAt: { lt: tomorrow } },
      select: {
        amountKobo: true,
        direction: true,
        goalId: true,
      },
    });

    const estimatedBalanceKobo = transactions.reduce((sum, tx) => {
      const amount = Number(tx.amountKobo);
      return tx.direction === 'in' ? sum + amount : sum - amount;
    }, 0);

    const goalSavedKobo = transactions.reduce((sum, tx) => {
      if (tx.goalId !== goal.id) return sum;
      const amount = Number(tx.amountKobo);
      return tx.direction === 'in' ? sum + amount : sum - amount;
    }, 0);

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

    return {
      ok: true as const,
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
        goalSavedKobo,
        estimatedBalanceKobo,
      },
    };
  }
}
