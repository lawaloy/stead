import { transactionView, utcDate } from '../balances/ledger';
import { Prisma } from '@prisma/client';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { ListTransactionsQueryDto } from './dto/list-transactions.dto';
import { UpdateTransactionDto } from './dto/update-transaction.dto';
import {
  ConfirmTransactionImportDto,
  PreviewTransactionImportDto,
} from './dto/transaction-import.dto';
import { parseTransactionImport } from './transaction-import.parser';
import type {
  OkResponse,
  Transaction,
  TransactionDirection,
  TransactionImportPreview,
  TransactionImportResult,
} from '../contracts/generated/types.gen';

@Injectable()
export class TransactionsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    userId: string,
    dto: CreateTransactionDto,
  ): Promise<Transaction> {
    if (dto.goalId) await this.ensureGoalBelongsToUser(dto.goalId, userId);
    if (dto.cashAccountId) await this.ensureAccount(dto.cashAccountId, userId);

    const transferRef = dto.transferRef?.trim() || null;
    this.checkTransfer(transferRef, dto.cashAccountId, dto.goalId);
    const transaction = await this.prisma.transaction.create({
      data: {
        userId,
        goalId: dto.goalId || null,
        cashAccountId: dto.cashAccountId,
        transferRef: transferRef ?? undefined,
        direction: dto.direction,
        amountKobo: BigInt(dto.amountKobo),
        occurredAt: new Date(dto.occurredAt),
        note: dto.note || null,
      },
    });

    return transactionView(transaction);
  }

  async list(
    userId: string,
    query: ListTransactionsQueryDto,
  ): Promise<Transaction[]> {
    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;

    const transactions = await this.prisma.transaction.findMany({
      where: {
        userId,
        occurredAt: {
          gte: from,
          lte: to,
        },
      },
      orderBy: { occurredAt: 'desc' },
    });

    return transactions.map((transaction) => transactionView(transaction));
  }

  async previewImport(
    userId: string,
    dto: PreviewTransactionImportDto,
  ): Promise<TransactionImportPreview> {
    if (dto.goalId) await this.ensureGoalBelongsToUser(dto.goalId, userId);
    if (dto.cashAccountId) await this.ensureAccount(dto.cashAccountId, userId);
    const rows = parseTransactionImport(dto.csv);
    const fingerprints = rows.flatMap((row) =>
      row.fingerprint ? [row.fingerprint] : [],
    );
    const duplicates = new Set(
      (
        await this.prisma.transaction.findMany({
          where: {
            userId,
            cashAccountId: dto.cashAccountId ?? null,
            importFingerprint: { in: fingerprints },
          },
          select: { importFingerprint: true },
        })
      ).flatMap((row) =>
        row.importFingerprint ? [row.importFingerprint] : [],
      ),
    );
    const possible = new Set<string>();
    if (dto.cashAccountId) {
      const existing = await this.prisma.transaction.findMany({
        where: { userId, cashAccountId: dto.cashAccountId },
        select: { occurredAt: true, direction: true, amountKobo: true },
      });
      for (const entry of existing)
        possible.add(
          [utcDate(entry.occurredAt), entry.direction, entry.amountKobo].join(
            '/',
          ),
        );
    }
    const previewRows = rows.map((row) => ({
      possibleDuplicate:
        row.occurredAt &&
        row.fingerprint &&
        !duplicates.has(row.fingerprint) &&
        possible.has(
          [row.occurredAt.slice(0, 10), row.direction, row.amountKobo].join(
            '/',
          ),
        )
          ? true
          : undefined,
      ...row,
      duplicate: row.fingerprint ? duplicates.has(row.fingerprint) : false,
    }));

    return {
      rows: previewRows,
      readyCount: previewRows.filter(
        (row) => !row.error && !row.duplicate && !row.possibleDuplicate,
      ).length,
      duplicateCount: previewRows.filter((row) => row.duplicate).length,
      invalidCount: previewRows.filter((row) => Boolean(row.error)).length,
    };
  }

  async confirmImport(
    userId: string,
    dto: ConfirmTransactionImportDto,
  ): Promise<TransactionImportResult> {
    if (dto.goalId) await this.ensureGoalBelongsToUser(dto.goalId, userId);
    if (dto.cashAccountId) await this.ensureAccount(dto.cashAccountId, userId);
    const selected = new Set(dto.rowNumbers);
    const rows = parseTransactionImport(dto.csv).filter((row) =>
      selected.has(row.rowNumber),
    );
    const found = new Set(rows.map((row) => row.rowNumber));
    const missingRows = dto.rowNumbers.filter(
      (rowNumber) => !found.has(rowNumber),
    );
    const invalidRows = rows.filter(
      (row) =>
        row.error ||
        !row.fingerprint ||
        !row.occurredAt ||
        !row.direction ||
        row.amountKobo === null,
    );
    if (missingRows.length > 0 || invalidRows.length > 0) {
      throw new BadRequestException({
        message: 'Only valid rows from the current preview can be imported',
        details: {
          rowNumbers: [
            ...missingRows,
            ...invalidRows.map((row) => row.rowNumber),
          ],
        },
      });
    }

    const result = await this.prisma.transaction.createMany({
      data: rows.map((row) => ({
        userId,
        goalId: dto.goalId ?? null,
        cashAccountId: dto.cashAccountId,
        direction: row.direction as TransactionDirection,
        amountKobo: BigInt(row.amountKobo as number),
        occurredAt: new Date(row.occurredAt as string),
        note: row.note,
        importFingerprint: row.fingerprint,
      })),
      skipDuplicates: true,
    });

    return {
      importedCount: result.count,
      duplicateCount: rows.length - result.count,
    };
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateTransactionDto,
  ): Promise<Transaction> {
    const current = await this.ensureTransactionBelongsToUser(id, userId);
    if (dto.goalId) await this.ensureGoalBelongsToUser(dto.goalId, userId);
    if (dto.cashAccountId) await this.ensureAccount(dto.cashAccountId, userId);

    const transferRef =
      dto.transferRef === undefined
        ? undefined
        : dto.transferRef?.trim() || null;
    this.checkTransfer(
      transferRef === undefined ? current.transferRef : transferRef,
      dto.cashAccountId === undefined
        ? current.cashAccountId
        : dto.cashAccountId,
      dto.goalId === undefined ? current.goalId : dto.goalId,
    );
    const transaction = await this.prisma.transaction
      .update({
        where: { id },
        data: {
          cashAccountId: dto.cashAccountId,
          transferRef,
          distinctPayment: current.distinctPayment ? false : undefined,
          direction: dto.direction,
          amountKobo:
            dto.amountKobo === undefined ? undefined : BigInt(dto.amountKobo),
          occurredAt:
            dto.occurredAt === undefined ? undefined : new Date(dto.occurredAt),
          goalId: dto.goalId,
          note: dto.note,
        },
      })
      .catch((error: unknown) => {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        )
          throw new ConflictException(
            'This import already exists in that account. Review both entries.',
          );
        throw error;
      });
    return transactionView(transaction);
  }
  private checkTransfer(
    ref: string | null | undefined,
    account: string | null | undefined,
    goal: string | null | undefined,
  ) {
    if (ref && (!account || goal))
      throw new BadRequestException(
        'Transfers need an account and cannot be linked to a goal.',
      );
  }
  private async ensureAccount(id: string, userId: string) {
    const account = await this.prisma.cashAccount.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!account) throw new NotFoundException('Account not found.');
  }
  async remove(userId: string, id: string): Promise<OkResponse> {
    await this.ensureTransactionBelongsToUser(id, userId);
    await this.prisma.transaction.delete({ where: { id } });
    return { ok: true };
  }

  private async ensureGoalBelongsToUser(goalId: string, userId: string) {
    const goal = await this.prisma.goal.findFirst({
      where: { id: goalId, userId },
      select: { id: true },
    });
    if (!goal) throw new NotFoundException('Goal not found');
  }

  private async ensureTransactionBelongsToUser(id: string, userId: string) {
    const transaction = await this.prisma.transaction.findFirst({
      where: { id, userId },
      select: {
        id: true,
        cashAccountId: true,
        transferRef: true,
        goalId: true,
        distinctPayment: true,
      },
    });
    if (!transaction) throw new NotFoundException('Transaction not found');
    return transaction;
  }
}
