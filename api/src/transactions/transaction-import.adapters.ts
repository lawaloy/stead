import { BadRequestException } from '@nestjs/common';
import {
  bankLayouts,
  parseBankDate,
  squashHeader,
  type BankLayout,
  type BankLayoutId,
} from './transaction-import.bank-layouts';
import { parseCsvRecords } from './transaction-import.csv';

const CANONICAL_HEADERS = ['date', 'description', 'amount', 'type'] as const;

const DATE_ALIASES = [
  'date',
  'transaction date',
  'value date',
  'posting date',
] as const;
const DESCRIPTION_ALIASES = [
  'description',
  'narration',
  'particulars',
  'details',
] as const;

export type TransactionImportAdapterId =
  'stead-canonical' | 'provisional-debit-credit' | `bank-${BankLayoutId}`;

export type TransactionImportAdapter = {
  id: TransactionImportAdapterId;
  matches: (headers: string[]) => boolean;
  toCanonicalCsv: (records: string[][]) => string;
};

const normalizeHeader = (header: string, index: number) =>
  (index === 0 ? header.replace(/^\uFEFF/, '') : header).trim().toLowerCase();

const csvEscape = (value: string) => {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
};

const findHeaderIndex = (headers: string[], aliases: readonly string[]) => {
  for (const alias of aliases) {
    const index = headers.indexOf(alias);
    if (index !== -1) return index;
  }
  return -1;
};

const toIsoDate = (value: string) => {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;

  const slash = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slash) {
    const day = slash[1].padStart(2, '0');
    const month = slash[2].padStart(2, '0');
    return `${slash[3]}-${month}-${day}`;
  }

  const dash = trimmed.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
  if (dash) {
    const day = dash[1].padStart(2, '0');
    const month = dash[2].padStart(2, '0');
    return `${dash[3]}-${month}-${day}`;
  }

  return trimmed;
};

const amountPresent = (value: string | undefined) =>
  Boolean(value?.trim().replace(/^(?:NGN|₦)\s*/i, ''));

const steadCanonicalAdapter: TransactionImportAdapter = {
  id: 'stead-canonical',
  matches: (headers) =>
    CANONICAL_HEADERS.every((header) => headers.includes(header)),
  toCanonicalCsv: (records) =>
    records.map((record) => record.map(csvEscape).join(',')).join('\n'),
};

/**
 * Provisional layout for common statement exports that use separate debit and
 * credit amount columns instead of amount+type. Not tied to a branded bank —
 * validate against consented customer samples before claiming institution support.
 */
const provisionalDebitCreditAdapter: TransactionImportAdapter = {
  id: 'provisional-debit-credit',
  matches: (headers) => {
    if (steadCanonicalAdapter.matches(headers)) return false;
    return (
      findHeaderIndex(headers, DATE_ALIASES) !== -1 &&
      findHeaderIndex(headers, DESCRIPTION_ALIASES) !== -1 &&
      headers.includes('debit') &&
      headers.includes('credit')
    );
  },
  toCanonicalCsv: (records) => {
    const headers = records[0].map(normalizeHeader);
    const dateIndex = findHeaderIndex(headers, DATE_ALIASES);
    const descriptionIndex = findHeaderIndex(headers, DESCRIPTION_ALIASES);
    const debitIndex = headers.indexOf('debit');
    const creditIndex = headers.indexOf('credit');

    const lines = ['date,description,amount,type'];
    for (const record of records.slice(1)) {
      const credit = record[creditIndex] ?? '';
      const debit = record[debitIndex] ?? '';
      const creditFilled = amountPresent(credit);
      const debitFilled = amountPresent(debit);

      let amount = '';
      let type = '';
      if (creditFilled && !debitFilled) {
        amount = credit.trim();
        type = 'credit';
      } else if (debitFilled && !creditFilled) {
        amount = debit.trim();
        type = 'debit';
      } else if (creditFilled && debitFilled) {
        // Leave blank so the canonical parser attaches a row-level error.
        amount = '';
        type = '';
      }

      lines.push(
        [
          toIsoDate(record[dateIndex] ?? ''),
          record[descriptionIndex] ?? '',
          amount,
          type,
        ]
          .map(csvEscape)
          .join(','),
      );
    }
    return lines.join('\n');
  },
};

const MAX_PREAMBLE_ROWS = 40;

type BankColumns = {
  date: number;
  parts: number[];
  debit: number;
  credit: number;
};

const bankColumns = (
  layout: BankLayout,
  rawHeaders: string[],
): BankColumns | null => {
  const headers = rawHeaders.map(squashHeader);
  const date = findHeaderIndex(headers, layout.date);
  const debit = findHeaderIndex(headers, layout.debit);
  const credit = findHeaderIndex(headers, layout.credit);
  const parts: number[] = [];
  for (const part of layout.descriptionParts) {
    const index = findHeaderIndex(headers, part.aliases);
    if (index !== -1) parts.push(index);
    else if (!part.optional) return null;
  }
  if (
    date === -1 ||
    debit === -1 ||
    credit === -1 ||
    layout.requires.some((group) => findHeaderIndex(headers, group) === -1)
  )
    return null;
  return { date, parts, debit, credit };
};

/**
 * Branded layout, matched only when all of the layout's verified columns are
 * present. Dates use the bank's own printed format; anything else is passed
 * through so the canonical parser rejects that row.
 */
const bankAdapter = (layout: BankLayout): TransactionImportAdapter => ({
  id: `bank-${layout.id}`,
  matches: (headers) => bankColumns(layout, headers) !== null,
  toCanonicalCsv: (records) => {
    const columns = bankColumns(layout, records[0])!;
    const filled = (value: string | undefined) =>
      amountPresent(value) && !layout.emptyAmount.test(value!.trim());

    const lines = ['date,description,amount,type'];
    for (const record of records.slice(1)) {
      const credit = record[columns.credit] ?? '';
      const debit = record[columns.debit] ?? '';
      const date = (record[columns.date] ?? '').trim();
      const creditFilled = filled(credit);
      const debitFilled = filled(debit);
      // Wrapped remarks can continue on a row with no date or amount.
      if (!date && !creditFilled && !debitFilled) continue;

      let amount = '';
      let type = '';
      if (creditFilled && !debitFilled) {
        amount = credit.trim();
        type = 'credit';
      } else if (debitFilled && !creditFilled) {
        amount = debit.trim();
        type = 'debit';
      }

      const description = columns.parts
        .map((index) => (record[index] ?? '').trim())
        .filter(Boolean)
        .join(' - ');
      lines.push(
        [
          parseBankDate(date, layout.dateFormats) ?? date,
          description,
          amount,
          type,
        ]
          .map(csvEscape)
          .join(','),
      );
    }
    return lines.join('\n');
  },
});

const bankAdapters = bankLayouts.map(bankAdapter);

export const transactionImportAdapters: TransactionImportAdapter[] = [
  steadCanonicalAdapter,
  ...bankAdapters,
  provisionalDebitCreditAdapter,
];

export const toCanonicalImportCsv = (csv: string): string => {
  const records = parseCsvRecords(csv);
  if (records.length === 0) {
    throw new BadRequestException('CSV is empty');
  }

  const headers = records[0].map(normalizeHeader);
  if (!steadCanonicalAdapter.matches(headers)) {
    // Spreadsheet exports may put account details above the table.
    for (const [index, record] of records
      .slice(0, MAX_PREAMBLE_ROWS)
      .entries()) {
      const bank = bankAdapters.find((candidate) =>
        candidate.matches(record.map(normalizeHeader)),
      );
      if (bank) return bank.toCanonicalCsv(records.slice(index));
    }
  }
  const adapter = transactionImportAdapters.find((candidate) =>
    candidate.matches(headers),
  );
  if (!adapter) {
    throw new BadRequestException(
      `CSV must include these columns: ${CANONICAL_HEADERS.join(', ')}`,
    );
  }

  return adapter.toCanonicalCsv(records);
};
