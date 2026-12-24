import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PlanCadence, PlanEntry, PlanEntryKind } from '@prisma/client';
import type {
  PlanEntry as PlanEntryView,
  PlanResponse,
} from '../contracts/generated/types.gen';
import { DashboardService } from '../dashboard/dashboard.service';
import { exactKobo } from '../balances/ledger';
import { PrismaService } from '../prisma/prisma.service';
import { parseUtcDate, utcDate } from './dates';
import { forecastPlan, gapChangeExplanation } from './forecast';
import { PlanCashService } from './plan-cash.service';
import type { CreatePlanEntryDto } from './dto/create-plan-entry.dto';
import type { UpdatePlanEntryDto } from './dto/update-plan-entry.dto';

const KINDS = new Set(['income', 'essential', 'repayment', 'goal']);
const CADENCES = new Set(['one_off', 'biweekly', 'monthly']);

@Injectable()
export class PlansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dashboard: DashboardService,
    private readonly planCash: PlanCashService,
  ) {}

  async getPlan(userId: string, today = new Date()): Promise<PlanResponse> {
    const plan = await this.prisma.plan.findUnique({
      where: { userId },
      include: {
        entries: { orderBy: [{ dueOn: 'asc' }, { createdAt: 'asc' }] },
      },
    });
    const entries = (plan?.entries ?? []).map((entry) => this.serialize(entry));
    const todayOn = utcDate(today);
    const snapshot = await this.dashboard.getStability(userId, today);
    const goalDueOn =
      snapshot.ok === true ? snapshot.goal.dueDate.slice(0, 10) : null;
    const cash = await this.planCash.snapshot(userId, today, goalDueOn);
    const occurrences = cash.unmatchedOccurrences;

    const paused = (issues: string[]): PlanResponse => ({
      currency: 'NGN',
      updatedAt: plan?.updatedAt.toISOString() ?? null,
      entries,
      occurrences,
      matches: cash.matches,
      matchSuggestions: cash.matchSuggestions,
      gapChange: null,
      forecastPaused: true,
      balanceIssues: issues,
      forecast: null,
    });

    if (snapshot.ok !== true) {
      return paused([snapshot.message]);
    }

    if (snapshot.balanceIssues.length) {
      return paused(snapshot.balanceIssues);
    }

    const forecastSnapshot = {
      goalName: snapshot.goal.name,
      goalDueOn: snapshot.goal.dueDate.slice(0, 10),
      remainingObligationKobo: snapshot.metrics.remainingObligationKobo,
      estimatedBalanceKobo: snapshot.metrics.estimatedBalanceKobo,
      goalSavedKobo: snapshot.metrics.goalSavedKobo,
      goalTotalKobo: snapshot.goal.amountTotalKobo,
    };
    const forecast = forecastPlan({
      snapshot: forecastSnapshot,
      today: todayOn,
      horizonEnd: cash.horizonEnd,
      occurrences,
    });
    if ('error' in forecast) {
      throw new BadRequestException(forecast.error);
    }

    const unmatchedForecast = forecastPlan({
      snapshot: forecastSnapshot,
      today: todayOn,
      horizonEnd: cash.horizonEnd,
      occurrences: cash.occurrences,
    });
    const matchedNames = cash.matches.flatMap((match) => {
      const entry = entries.find((item) => item.id === match.planEntryId);
      return entry ? [entry.name] : [];
    });
    const previousGap =
      'error' in unmatchedForecast ? undefined : unmatchedForecast.firstGap;
    const explanation = gapChangeExplanation({
      previous: previousGap,
      current: forecast.firstGap,
      matchedNames,
    });

    return {
      currency: 'NGN',
      updatedAt: plan?.updatedAt.toISOString() ?? null,
      entries,
      occurrences,
      matches: cash.matches,
      matchSuggestions: cash.matchSuggestions,
      gapChange: explanation
        ? {
            explanation,
            previousFirstGap: previousGap ?? null,
            currentFirstGap: forecast.firstGap ?? null,
          }
        : null,
      forecastPaused: false,
      balanceIssues: [],
      forecast,
    };
  }

  confirmMatch(
    userId: string,
    input: {
      transactionId: string;
      planEntryId: string;
      occurrenceOn: string;
    },
  ) {
    return this.planCash.confirmMatch(userId, input);
  }

  skipMatch(
    userId: string,
    input: {
      transactionId: string;
      planEntryId: string;
      occurrenceOn: string;
    },
  ) {
    return this.planCash.skipMatch(userId, input);
  }

  unmatch(userId: string, matchId: string) {
    return this.planCash.unmatch(userId, matchId);
  }

  async createEntry(
    userId: string,
    dto: CreatePlanEntryDto,
  ): Promise<PlanEntryView> {
    const input = await this.normalize(userId, dto, true);
    const created = await this.prisma.$transaction(async (tx) => {
      const plan = await tx.plan.upsert({
        where: { userId },
        create: { userId, currency: 'NGN' },
        update: { updatedAt: new Date() },
      });
      return tx.planEntry.create({
        data: {
          userId,
          planId: plan.id,
          kind: input.kind,
          name: input.name,
          amountKobo: BigInt(input.amountKobo),
          startsOn: input.startsOn,
          dueOn: input.dueOn,
          cadence: input.cadence,
          endsOn: input.endsOn,
          goalId: input.goalId,
        },
      });
    });
    return this.serialize(created);
  }

  async updateEntry(
    userId: string,
    entryId: string,
    dto: UpdatePlanEntryDto,
  ): Promise<PlanEntryView> {
    if (
      dto.kind === undefined &&
      dto.name === undefined &&
      dto.amountKobo === undefined &&
      dto.startsOn === undefined &&
      dto.dueOn === undefined &&
      dto.cadence === undefined &&
      dto.endsOn === undefined &&
      dto.goalId === undefined
    ) {
      throw new BadRequestException('At least one plan field is required');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.planEntry.findFirst({
        where: { id: entryId, userId },
      });
      if (!existing) throw new NotFoundException('Plan entry not found');
      const input = await this.normalize(
        userId,
        {
          kind: dto.kind ?? existing.kind,
          name: dto.name ?? existing.name,
          amountKobo: dto.amountKobo ?? exactKobo(existing.amountKobo),
          startsOn: dto.startsOn ?? utcDate(existing.startsOn),
          dueOn: dto.dueOn ?? utcDate(existing.dueOn),
          cadence: dto.cadence ?? existing.cadence,
          endsOn:
            dto.endsOn === undefined
              ? existing.endsOn
                ? utcDate(existing.endsOn)
                : null
              : dto.endsOn,
          goalId: dto.goalId === undefined ? existing.goalId : dto.goalId,
        },
        false,
      );
      await tx.plan.update({
        where: { id: existing.planId },
        data: { updatedAt: new Date() },
      });
      return tx.planEntry.update({
        where: { id: existing.id },
        data: {
          kind: input.kind,
          name: input.name,
          amountKobo: BigInt(input.amountKobo),
          startsOn: input.startsOn,
          dueOn: input.dueOn,
          cadence: input.cadence,
          endsOn: input.endsOn,
          goalId: input.goalId,
        },
      });
    });
    return this.serialize(updated);
  }

  async deleteEntry(userId: string, entryId: string) {
    const deleted = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.planEntry.findFirst({
        where: { id: entryId, userId },
      });
      if (!existing) throw new NotFoundException('Plan entry not found');
      await tx.planEntry.delete({ where: { id: existing.id } });
      await tx.plan.update({
        where: { id: existing.planId },
        data: { updatedAt: new Date() },
      });
      return existing;
    });
    return { ok: true as const, id: deleted.id };
  }

  private async normalize(
    userId: string,
    dto: {
      kind: string;
      name: string;
      amountKobo: number;
      startsOn?: string;
      dueOn: string;
      cadence: string;
      endsOn?: string | null;
      goalId?: string | null;
    },
    creating: boolean,
  ) {
    const name = dto.name.trim();
    if (!name) throw new BadRequestException('name must not be blank');
    if (!KINDS.has(dto.kind)) {
      throw new BadRequestException('kind is invalid');
    }
    if (!CADENCES.has(dto.cadence)) {
      throw new BadRequestException('cadence is invalid');
    }
    if (!Number.isSafeInteger(dto.amountKobo) || dto.amountKobo < 1) {
      throw new BadRequestException(
        'amountKobo must be a positive safe integer',
      );
    }
    const dueOn = parseUtcDate(dto.dueOn);
    const startsOn = parseUtcDate(dto.startsOn ?? dto.dueOn);
    if (!dueOn || !startsOn) {
      throw new BadRequestException('Enter a valid UTC date as YYYY-MM-DD.');
    }
    let endsOn: Date | null = null;
    if (dto.endsOn) {
      endsOn = parseUtcDate(dto.endsOn);
      if (!endsOn) {
        throw new BadRequestException('Enter a valid UTC date as YYYY-MM-DD.');
      }
      if (utcDate(endsOn) < utcDate(startsOn)) {
        throw new BadRequestException('endsOn must be on or after startsOn');
      }
    }
    let goalId: string | null = dto.goalId ?? null;
    if (goalId) {
      const goal = await this.prisma.goal.findFirst({
        where: { id: goalId, userId },
        select: { id: true },
      });
      if (!goal) throw new NotFoundException('Goal not found');
    } else if (!creating && dto.goalId === null) {
      goalId = null;
    }

    return {
      kind: dto.kind as PlanEntryKind,
      name,
      amountKobo: dto.amountKobo,
      startsOn,
      dueOn,
      cadence: dto.cadence as PlanCadence,
      endsOn,
      goalId,
    };
  }

  serialize(entry: PlanEntry): PlanEntryView {
    if (!KINDS.has(entry.kind) || !CADENCES.has(entry.cadence)) {
      throw new BadRequestException('Unsupported plan entry.');
    }
    return {
      id: entry.id,
      userId: entry.userId,
      kind: entry.kind,
      name: entry.name,
      amountKobo: exactKobo(entry.amountKobo),
      startsOn: utcDate(entry.startsOn),
      dueOn: utcDate(entry.dueOn),
      cadence: entry.cadence,
      endsOn: entry.endsOn ? utcDate(entry.endsOn) : null,
      goalId: entry.goalId,
      createdAt: entry.createdAt.toISOString(),
      updatedAt: entry.updatedAt.toISOString(),
    };
  }
}
