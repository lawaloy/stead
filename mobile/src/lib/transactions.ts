import type {
  Transaction,
  UpdateTransactionRequest,
} from '../contracts/generated/types.gen';

export type TransactionFilter = 'all' | Transaction['direction'];

export const filterTransactions = (
  transactions: Transaction[],
  filter: TransactionFilter,
) =>
  filter === 'all'
    ? transactions
    : transactions.filter(
        (transaction) =>
          !transaction.transferRef && transaction.direction === filter,
      );

export const calculateNetKobo = (transactions: Transaction[]) =>
  transactions.reduce(
    (total, transaction) =>
      total +
      (transaction.direction === 'in'
        ? transaction.amountKobo
        : -transaction.amountKobo),
    0,
  );

export const replaceTransactionInList = (
  transactions: Transaction[] | undefined,
  updated: Transaction,
): Transaction[] => {
  if (!transactions?.length) return [updated];
  const index = transactions.findIndex(
    (transaction) => transaction.id === updated.id,
  );
  if (index === -1) return [...transactions, updated];
  return transactions.map((transaction) =>
    transaction.id === updated.id ? updated : transaction,
  );
};

export const formatKoboAsNaira = (amountKobo: number) => {
  const absolute = Math.abs(amountKobo);
  const whole = Math.trunc(absolute / 100).toLocaleString('en-NG');
  const fraction = String(absolute % 100).padStart(2, '0');
  const sign = amountKobo < 0 ? '-' : '';
  return `${sign}\u20a6${whole}.${fraction}`;
};

export const formatTransactionDate = (occurredAt: string) =>
  new Date(occurredAt).toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

const datePartsToInput = (date: Date) =>
  [
    String(date.getFullYear()).padStart(4, '0'),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');

export const shiftDateInput = (iso: string, days: number) => {
  const date = new Date(iso + 'T12:00:00.000Z');
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

export const todayDateInput = (now = new Date()) => datePartsToInput(now);

export const isoToDateInput = (occurredAt: string) => occurredAt.slice(0, 10);

export const dateInputToIso = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;

  const date = new Date(`${value}T12:00:00.000Z`);
  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    return null;
  }

  return date.toISOString();
};

export const resolveTransactionGoalId = (
  currentGoalId: string | null,
  tagGoal: boolean,
  activeGoalId: string | null,
) => (tagGoal ? (activeGoalId ?? currentGoalId) : null);

export const koboToNairaInput = (amountKobo: number) => {
  const whole =
    (amountKobo < 0 ? '-' : '') + Math.trunc(Math.abs(amountKobo) / 100);
  const fraction = Math.abs(amountKobo % 100);
  return fraction === 0
    ? String(whole)
    : `${whole}.${String(fraction).padStart(2, '0')}`;
};

// Optional inputs distinguish a blank field from an explicit zero.
export const optionalNairaInputToKobo = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(trimmed)) return null;
  const normalized = trimmed.replace(/,/g, '');

  const [whole, fraction = ''] = normalized.split('.');
  const amount = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  if (amount > BigInt(Number.MAX_SAFE_INTEGER)) return null;

  return Number(amount);
};

export const nairaInputToKobo = (value: string) =>
  optionalNairaInputToKobo(value) || null;

export type TransactionUpdateForm = {
  direction: Transaction['direction'];
  amountNaira: string;
  occurredOn: string;
  note: string;
  tagGoal: boolean;
  goalSelectionChanged: boolean;
  currentGoalId: string | null;
  activeGoalId?: string;
};

export const buildTransactionUpdatePayload = (
  form: TransactionUpdateForm,
): UpdateTransactionRequest | null => {
  const amountKobo = nairaInputToKobo(form.amountNaira);
  const occurredAt = dateInputToIso(form.occurredOn);
  if (amountKobo === null || occurredAt === null) return null;
  if (form.goalSelectionChanged && form.tagGoal && !form.activeGoalId) {
    return null;
  }

  const payload: UpdateTransactionRequest = {
    direction: form.direction,
    amountKobo,
    occurredAt,
    note: form.note.trim() || null,
  };
  if (form.goalSelectionChanged) {
    const targetGoalId = resolveTransactionGoalId(
      form.currentGoalId,
      form.tagGoal,
      form.activeGoalId ?? null,
    );
    if (targetGoalId !== form.currentGoalId) {
      payload.goalId = targetGoalId;
    }
  }
  return payload;
};
