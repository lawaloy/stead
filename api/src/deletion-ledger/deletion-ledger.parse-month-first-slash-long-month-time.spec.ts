import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger month-first slash-separated long-month deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(
      join(tmpdir(), 'stead-ledger-parse-month-first-slash-long-month-'),
    );
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads a month-first slash-separated long-month date as midnight UTC', async () => {
    // Distinct from day-first slash-separated long-month
    // ("01/December/2026 00:00:00 GMT"), year-first slash-separated
    // long-month ("2026/December/01 00:00:00 GMT"), month-first hyphenated
    // long-month ("December-01-2026 00:00:00 GMT"), month-first dotted
    // long-month ("December.01.2026 00:00:00 GMT"), and US-locale
    // long-month ("December 01, 2026 00:00:00 GMT", spaces and a comma).
    // Java SimpleDateFormat MMMM/dd/yyyy and some loggers emit
    // "December/01/2026 00:00:00 GMT" (or UTC): a full month name, slashes,
    // a day, and a four-digit year, with no weekday or comma. Requiring
    // day-first or year-first order, hyphens, dots, spaces, a comma, a
    // three-letter month, a weekday, or ISO-8601 would skip those rows
    // and leave restored accounts in place. The later ISO entry is still
    // replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"December/01/2026 00:00:00 GMT"}',
        '{"accountId":"user_2","deletedAt":"December/01/2026 00:00:00 UTC"}',
        '{"accountId":"user_3","deletedAt":"2026-12-02T00:00:00.000Z"}',
        '',
      ].join('\n'),
    );

    await expect(ledger.readSince(new Date(0))).resolves.toEqual({
      entries: [
        { accountId: 'user_1', deletedAt: at('2026-12-01T00:00:00.000Z') },
        { accountId: 'user_2', deletedAt: at('2026-12-01T00:00:00.000Z') },
        { accountId: 'user_3', deletedAt: at('2026-12-02T00:00:00.000Z') },
      ],
      unreadable: 0,
    });
  });
});
