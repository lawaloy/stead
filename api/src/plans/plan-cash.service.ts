import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma, PlanEntry } from '@prisma/client';
import { exactKobo, nextDay } from '../balances/ledger';
import { PrismaService } from '../prisma/prisma.service';
import { parseUtcDate, utcDate } from './dates';
import {
  keepStoredMatch,
  occurrenceKey,
  proposeMatches,
  transactionMatchesOccurrence,
  reservedCommitmentKobo,
  skipKey,
  unmatchedOccurrences,
  type MatchableTransaction,
  type PlanMatchSuggestion,
  type PlanPaymentMatchView,
} from './matching';
import {
  expandOccurrences,
  forecastHorizonEnd,
  type PlanOccurrence,
  type RecurringPlanEntry,
} from './recurrence';

type MatchInput = Pick<
  PlanMatchSuggestion,
  'transactionId' | 'planEntryId' | 'occurrenceOn'
>;
type Db = Prisma.TransactionClient | PrismaService;

const KINDS = new Set(['income', 'essential', 'repayment', 'goal']);
const CADENCES = new Set(['one_off', 'biweekly', 'monthly']);

@Injectable()
export class PlanCashService {
  constructor(private readonly prisma: PrismaService) {}

  private async reconcile(
    userId: string,
    today: Date,
    db: Db,
    occurrences: PlanOccurrence[],
  ) {
    const todayOn = utcDate(today);
    const [stored, skips, transactions] = await Promise.all([
      db.planPaymentMatch.findMany({ where: { userId } }),
      db.planMatchSkip.findMany({ where: { userId } }),
      db.transaction.findMany({
        where: { userId, occurredAt: { lt: nextDay(today) } },
        select: {
          id: true,
          amountKobo: true,
          direction: true,
          occurredAt: true,
          transferRef: true,
        },
      }),
    ]);
    const matchable = transactions.map((row) => this.toMatchable(row));
    const transactionById = new Map(matchable.map((row) => [row.id, row]));
    const occurrenceByKey = new Map(
      occurrences.map((row) => [
        occurrenceKey(row.entryId, row.occurrenceOn),
        row,
      ]),
    );
    const staleIds: string[] = [];
    const liveMatches: typeof stored = [];
    for (const row of stored) {
      const occurrence = occurrenceByKey.get(
        occurrenceKey(row.planEntryId, utcDate(row.occurrenceOn)),
      );
      if (
        !keepStoredMatch(
          occurrence,
          transactionById.get(row.transactionId),
          todayOn,
        )
      ) {
        staleIds.push(row.id);
        continue;
      }
      liveMatches.push(row);
    }
    if (staleIds.length) {
      await db.planPaymentMatch.deleteMany({
        where: { userId, id: { in: staleIds } },
      });
    }
    const proposal = proposeMatches({
      occurrences,
      transactions: matchable,
      matchedTransactionIds: new Set(
        liveMatches.map((row) => row.transactionId),
      ),
      matchedOccurrenceKeys: new Set(
        liveMatches.map((row) =>
          occurrenceKey(row.planEntryId, utcDate(row.occurrenceOn)),
        ),
      ),
      skipped: new Set(
        skips.map((row) =>
          skipKey(
            row.transactionId,
            row.planEntryId,
            utcDate(row.occurrenceOn),
          ),
        ),
      ),
      today: todayOn,
    });
    if (proposal.auto.length) {
      // A unique conflict must not abort the dashboard's PostgreSQL transaction.
      await db.planPaymentMatch.createMany({
        data: proposal.auto.map((match) => ({
          userId,
          transactionId: match.transactionId,
          planEntryId: match.planEntryId,
          occurrenceOn: parseUtcDate(match.occurrenceOn) as Date,
          source: 'auto',
        })),
        skipDuplicates: true,
      });
    }
    return proposal.suggestions;
  }

  async snapshot(
    userId: string,
    today: Date,
    goalDueOn: string | null,
    db: Db = this.prisma,
  ) {
    const todayOn = utcDate(today);
    const { entries, occurrences, horizonEnd } = await this.loadOccurrences(
      userId,
      todayOn,
      goalDueOn,
      db,
    );
    const suggestions = await this.reconcile(userId, today, db, occurrences);
    const matches = await db.planPaymentMatch.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    });
    const matchedOccurrenceKeys = new Set(
      matches.map((row) =>
        occurrenceKey(row.planEntryId, utcDate(row.occurrenceOn)),
      ),
    );
    return {
      entries,
      occurrences,
      unmatchedOccurrences: unmatchedOccurrences(
        occurrences,
        matchedOccurrenceKeys,
      ),
      reservedCommitmentKobo: reservedCommitmentKobo(
        occurrences,
        matchedOccurrenceKeys,
      ),
      matches: matches.map((row) => this.serializeMatch(row)),
      matchSuggestions: suggestions,
      horizonEnd,
      matchedOccurrenceKeys,
    };
  }

  private async validatePair(userId: string, input: MatchInput) {
    const occurrenceOn = parseUtcDate(input.occurrenceOn);
    if (!occurrenceOn) {
      throw new BadRequestException('Enter a valid UTC date as YYYY-MM-DD.');
    }
    const [transaction, entry] = await Promise.all([
      this.prisma.transaction.findFirst({
        where: { id: input.transactionId, userId },
      }),
      this.prisma.planEntry.findFirst({
        where: { id: input.planEntryId, userId },
      }),
    ]);
    if (!transaction) throw new NotFoundException('Transaction not found');
    if (!entry) throw new NotFoundException('Plan entry not found');
    const today = utcDate(new Date());
    const item = expandOccurrences(
      this.toRecurring(entry),
      today,
      forecastHorizonEnd(today),
    ).find((candidate) => candidate.occurrenceOn === input.occurrenceOn);
    if (
      !item ||
      !transactionMatchesOccurrence(this.toMatchable(transaction), item, today)
    ) {
      throw new BadRequestException(
        'The payment no longer matches this planned amount, direction or date. Refresh your plan.',
      );
    }
    return { transaction, entry, occurrenceOn };
  }

  async confirmMatch(userId: string, input: MatchInput) {
    const { transaction, entry, occurrenceOn } = await this.validatePair(
      userId,
      input,
    );
    const existing = await this.prisma.planPaymentMatch.findFirst({
      where: {
        userId,
        OR: [
          { transactionId: transaction.id },
          { planEntryId: entry.id, occurrenceOn },
        ],
      },
    });
    if (existing) {
      throw new BadRequestException(
        'That payment or planned entry is already matched.',
      );
    }
    await this.prisma.planMatchSkip.deleteMany({
      where: {
        userId,
        transactionId: transaction.id,
        planEntryId: entry.id,
        occurrenceOn,
      },
    });
    const created = await this.prisma.planPaymentMatch.create({
      data: {
        userId,
        transactionId: transaction.id,
        planEntryId: entry.id,
        occurrenceOn,
        source: 'manual',
      },
    });
    return this.serializeMatch(created);
  }

  async skipMatch(userId: string, input: MatchInput) {
    const { occurrenceOn } = await this.validatePair(userId, input);
    const match = await this.prisma.planPaymentMatch.findFirst({
      where: {
        userId,
        transactionId: input.transactionId,
        planEntryId: input.planEntryId,
        occurrenceOn,
      },
    });
    if (match) {
      await this.prisma.planPaymentMatch.delete({ where: { id: match.id } });
    }
    await this.prisma.planMatchSkip.upsert({
      where: {
        userId_transactionId_planEntryId_occurrenceOn: {
          userId,
          transactionId: input.transactionId,
          planEntryId: input.planEntryId,
          occurrenceOn,
        },
      },
      create: {
        userId,
        transactionId: input.transactionId,
        planEntryId: input.planEntryId,
        occurrenceOn,
      },
      update: {},
    });
    return { ok: true as const };
  }

  async unmatch(userId: string, matchId: string) {
    const match = await this.prisma.planPaymentMatch.findFirst({
      where: { id: matchId, userId },
    });
    if (!match) throw new NotFoundException('Match not found');
    await this.prisma.planPaymentMatch.delete({ where: { id: match.id } });
    await this.prisma.planMatchSkip.upsert({
      where: {
        userId_transactionId_planEntryId_occurrenceOn: {
          userId,
          transactionId: match.transactionId,
          planEntryId: match.planEntryId,
          occurrenceOn: match.occurrenceOn,
        },
      },
      create: {
        userId,
        transactionId: match.transactionId,
        planEntryId: match.planEntryId,
        occurrenceOn: match.occurrenceOn,
      },
      update: {},
    });
    return { ok: true as const, id: match.id };
  }

  private async loadOccurrences(
    userId: string,
    todayOn: string,
    goalDueOn: string | null,
    db: Db,
  ) {
    const entries = await db.planEntry.findMany({
      where: { userId },
      orderBy: [{ dueOn: 'asc' }, { createdAt: 'asc' }],
    });
    const horizonEnd = forecastHorizonEnd(todayOn, goalDueOn);
    const occurrences = entries.flatMap((entry) =>
      expandOccurrences(this.toRecurring(entry), todayOn, horizonEnd),
    );
    return { entries, occurrences, horizonEnd };
  }

  private toRecurring(entry: PlanEntry): RecurringPlanEntry {
    if (!KINDS.has(entry.kind) || !CADENCES.has(entry.cadence)) {
      throw new BadRequestException('Unsupported plan entry.');
    }
    return {
      id: entry.id,
      kind: entry.kind,
      name: entry.name,
      amountKobo: exactKobo(entry.amountKobo),
      startsOn: utcDate(entry.startsOn),
      dueOn: utcDate(entry.dueOn),
      cadence: entry.cadence,
      endsOn: entry.endsOn ? utcDate(entry.endsOn) : null,
    };
  }

  private toMatchable(row: {
    id: string;
    amountKobo: bigint;
    direction: string;
    occurredAt: Date;
    transferRef: string | null;
  }): MatchableTransaction {
    return {
      id: row.id,
      amountKobo: exactKobo(row.amountKobo),
      direction: row.direction,
      occurredAt: row.occurredAt,
      transferRef: row.transferRef,
    };
  }

  serializeMatch(row: {
    id: string;
    transactionId: string;
    planEntryId: string;
    occurrenceOn: Date;
    source: string;
  }): PlanPaymentMatchView {
    if (row.source !== 'auto' && row.source !== 'manual') {
      throw new BadRequestException('Unsupported match source.');
    }
    return {
      id: row.id,
      transactionId: row.transactionId,
      planEntryId: row.planEntryId,
      occurrenceOn: utcDate(row.occurrenceOn),
      source: row.source,
    };
  }
}

export type PlanCashSnapshot = Awaited<ReturnType<PlanCashService['snapshot']>>;
export type { PlanMatchSuggestion, PlanOccurrence };
