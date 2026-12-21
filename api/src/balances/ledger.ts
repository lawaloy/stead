import { BadRequestException } from '@nestjs/common';
import type { CashAccount, Transaction as Entry, Prisma } from '@prisma/client';
import type {
  BalanceSheet,
  BalanceInput,
  Transaction,
} from '../contracts/generated/types.gen';

export const utcDate = (date: Date) => date.toISOString().slice(0, 10);
export const setupIssue =
  'Add an account and check its opening and closing balances.';
export const nextDay = (today: Date) => {
  const end = new Date(today);
  end.setUTCHours(24, 0, 0, 0);
  return end;
};

export const exactKobo = (amount: bigint) => {
  const value = Number(amount);
  if (!Number.isSafeInteger(value))
    throw new BadRequestException('Balance is outside the supported range.');
  return value;
};

export function accountInput(account: CashAccount): BalanceInput {
  if (
    account.currency !== 'NGN' ||
    (account.coverage !== 'complete' && account.coverage !== 'incomplete')
  )
    throw new BadRequestException('Unsupported account settings.');
  return {
    id: account.id,
    name: account.name,
    currency: account.currency,
    openingKobo: exactKobo(account.openingKobo),
    openingOn: utcDate(account.openingOn),
    closingKobo: exactKobo(account.closingKobo),
    checkedOn: utcDate(account.checkedOn),
    coverage: account.coverage,
  };
}

export function transactionView(
  row: Pick<
    Entry,
    | 'id'
    | 'userId'
    | 'goalId'
    | 'amountKobo'
    | 'direction'
    | 'occurredAt'
    | 'note'
    | 'createdAt'
  > &
    Partial<Pick<Entry, 'cashAccountId' | 'transferRef'>>,
): Transaction {
  if (row.direction !== 'in' && row.direction !== 'out')
    throw new Error(`Unsupported transaction direction: ${row.direction}`);
  return {
    id: row.id,
    userId: row.userId,
    goalId: row.goalId,
    amountKobo: exactKobo(row.amountKobo),
    direction: row.direction,
    occurredAt: row.occurredAt.toISOString(),
    note: row.note,
    createdAt: row.createdAt.toISOString(),
    cashAccountId: row.cashAccountId,
    transferRef: row.transferRef,
  };
}

const append = (map: Map<string, Entry[]>, key: string, row: Entry) => {
  const group = map.get(key);
  if (group) group.push(row);
  else map.set(key, [row]);
};

export function reconcile(
  accounts: CashAccount[],
  rows: Entry[],
  today: Date,
  goalId?: string,
) {
  const asOf = utcDate(today);
  const issues: string[] = [];
  if (!accounts.length) issues.push(setupIssue);
  const balances = new Map(
    accounts.map((account) => [
      account.id,
      { account, current: account.openingKobo, checked: account.openingKobo },
    ]),
  );
  const transfers = new Map<string, Entry[]>();
  const payments = new Map<string, Entry[]>();
  let unassigned = 0,
    unassignedNet = 0n,
    income = 0n,
    goalSaved = 0n;
  for (const row of rows) {
    const date = utcDate(row.occurredAt);
    if (date > asOf) continue;
    const account = row.cashAccountId
      ? balances.get(row.cashAccountId)
      : undefined;
    const amount = row.direction === 'in' ? row.amountKobo : -row.amountKobo;
    // Allocation history survives a new opening balance. It never creates cash.
    if (row.goalId === goalId && !row.transferRef) goalSaved += amount;
    const beforeOpening =
      !!account && row.occurredAt < account.account.openingOn;
    if (!account) {
      unassigned++;
      unassignedNet += amount;
    } else if (!beforeOpening) {
      account.current += amount;
      if (date <= utcDate(account.account.checkedOn)) account.checked += amount;
    }
    if (row.transferRef) {
      // Opening balances already include earlier activity. Keep those legs so a
      // later account can still pair with this side of the movement.
      append(transfers, row.transferRef, row);
    } else if (!beforeOpening) {
      if (row.direction === 'in') income += amount;
      append(
        payments,
        [row.cashAccountId, date, row.direction, row.amountKobo].join('/'),
        row,
      );
    }
  }
  if (unassigned)
    issues.push(
      `Assign ${unassigned} unassigned transaction(s) to an account in Activity.`,
    );
  for (const [ref, legs] of transfers) {
    // A reference whose every assigned leg is already inside an opening balance
    // cannot change current cash, so leave those historical rows unchecked.
    if (
      legs.every((leg) => {
        const opened = leg.cashAccountId
          ? balances.get(leg.cashAccountId)
          : undefined;
        return !!opened && leg.occurredAt < opened.account.openingOn;
      })
    )
      continue;
    const [a, b] = legs;
    if (
      legs.length !== 2 ||
      !a.cashAccountId ||
      !b.cashAccountId ||
      a.cashAccountId === b.cashAccountId ||
      a.direction === b.direction ||
      a.amountKobo !== b.amountKobo
    ) {
      issues.push(
        `Check transfer “${ref}”. Use the same reference on one debit and one equal credit in different accounts.`,
      );
    }
  }
  const possibleDuplicates = [...payments.values()]
    .filter(
      (group) => group.length > 1 && group.some((row) => !row.distinctPayment),
    )
    .map((group) => group.map(transactionView));
  if (possibleDuplicates.length)
    issues.push('Review possible duplicate payments.');
  // Once accounts exist, unattached history cannot be added to an opening balance.
  let total = accounts.length ? 0n : unassignedNet;
  const summaries = [...balances.values()].map(
    ({ account, current, checked }) => {
      const input = accountInput(account);
      const difference = checked - account.closingKobo;
      total += current;
      if (input.coverage !== 'complete')
        issues.push(
          `${account.name}: add missing activity, then confirm it is complete.`,
        );
      if (input.checkedOn !== asOf)
        issues.push(`${account.name}: update the closing balance for ${asOf}.`);
      if (difference !== 0n)
        issues.push(
          `${account.name}: check the opening balance and payments through ${input.checkedOn}.`,
        );
      return {
        ...input,
        id: account.id,
        updatedAt: account.updatedAt.toISOString(),
        calculatedKobo: exactKobo(current),
        differenceKobo: exactKobo(difference),
      };
    },
  );
  const sheet: BalanceSheet = {
    currency: 'NGN',
    asOf,
    accounts: summaries,
    totalKobo: exactKobo(total),
    externalIncomeKobo: exactKobo(income),
    issues,
    possibleDuplicates,
  };
  return { sheet, goalSavedKobo: exactKobo(goalSaved) };
}

export async function readLedger(
  db: Prisma.TransactionClient,
  userId: string,
  today: Date,
  goalId?: string,
) {
  const accounts = await db.cashAccount.findMany({
    where: { userId },
    orderBy: { name: 'asc' },
  });
  const rows = await db.transaction.findMany({
    where: { userId, occurredAt: { lt: nextDay(today) } },
  });
  return reconcile(accounts, rows, today, goalId);
}
