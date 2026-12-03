/**
 * Bank-specific statement layouts. Each layout is declared only from a layout
 * seen in a real, publicly available statement or export (see
 * docs/transaction-file-import.md for sources and confidence). A layout matches
 * only when every column it needs is present, so unknown exports still fall
 * through to the strict provisional adapter and its rejections.
 */

export type BankLayoutId = 'access' | 'gtbank' | 'kuda';

type DateFormat = 'dd-mmm-yy' | 'dd-mmm-yyyy' | 'dd/mm/yy hh:mm:ss';

type DescriptionPart = { aliases: string[]; optional?: boolean };

export type BankLayout = {
  id: BankLayoutId;
  bank: string;
  /** Headers are compared after `squashHeader`. */
  date: string[];
  /** Extra columns that must exist for the layout to match, never imported. */
  requires: string[][];
  descriptionParts: DescriptionPart[];
  debit: string[];
  credit: string[];
  dateFormats: DateFormat[];
  /** Unused debit/credit cell placeholders (besides an empty cell). */
  emptyAmount: RegExp;
};

export const squashHeader = (header: string) =>
  header
    .replace(/^\uFEFF/, '')
    .toLowerCase()
    .replace(/\./g, '')
    .replace(/\s+/g, ' ')
    .trim();

export const bankLayouts: BankLayout[] = [
  {
    // PDF statements: Posted Date, Value Date, Description, Debit (NGN),
    // Credit (NGN), Balance (NGN); older ones print Debit / Credit.
    id: 'access',
    bank: 'Access Bank',
    date: ['posted date'],
    requires: [['value date']],
    descriptionParts: [{ aliases: ['description'] }],
    debit: ['debit (ngn)', 'debit'],
    credit: ['credit (ngn)', 'credit'],
    dateFormats: ['dd-mmm-yy'],
    emptyAmount: /^-+$/,
  },
  {
    // Excel export: Trans. Date, Value. Date, Reference, Debits, Credits,
    // Balance, Originating Branch, Remarks; older: Trans Date ... Remarks.
    id: 'gtbank',
    bank: 'GTBank',
    date: ['trans date'],
    requires: [],
    descriptionParts: [{ aliases: ['remarks'] }],
    debit: ['debits', 'debit'],
    credit: ['credits', 'credit'],
    dateFormats: ['dd-mmm-yy', 'dd-mmm-yyyy'],
    emptyAmount: /^-+$/,
  },
  {
    // Excel export with a preamble above: Date/Time, Money In, Money out,
    // Category, To / From, Description, Balance.
    id: 'kuda',
    bank: 'Kuda',
    date: ['date/time'],
    requires: [],
    descriptionParts: [
      { aliases: ['to / from'], optional: true },
      { aliases: ['description'] },
    ],
    debit: ['money out'],
    credit: ['money in'],
    dateFormats: ['dd/mm/yy hh:mm:ss'],
    emptyAmount: /^-+$/,
  },
];

const MONTHS = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
];

const isoDate = (year: number, month: number, day: number) => {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  )
    return null;
  return date.toISOString().slice(0, 10);
};

/** Returns YYYY-MM-DD, or null so the canonical parser rejects the row. */
export const parseBankDate = (value: string, formats: DateFormat[]) => {
  const text = value.trim();
  for (const format of formats) {
    if (format === 'dd-mmm-yy' || format === 'dd-mmm-yyyy') {
      const match = text.match(
        format === 'dd-mmm-yy'
          ? /^(\d{2})-([A-Za-z]{3})-(\d{2})$/
          : /^(\d{2})-([A-Za-z]{3})-(\d{4})$/,
      );
      const month = match ? MONTHS.indexOf(match[2].toLowerCase()) + 1 : 0;
      if (match && month) {
        const year = Number(match[3]) + (match[3].length === 2 ? 2000 : 0);
        return isoDate(year, month, Number(match[1]));
      }
    } else {
      const match = text.match(/^(\d{2})\/(\d{2})\/(\d{2}) \d{2}:\d{2}:\d{2}$/);
      if (match)
        return isoDate(
          2000 + Number(match[3]),
          Number(match[2]),
          Number(match[1]),
        );
    }
  }
  return null;
};
