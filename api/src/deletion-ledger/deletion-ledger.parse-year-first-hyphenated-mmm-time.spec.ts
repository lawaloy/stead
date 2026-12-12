import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger year-first hyphenated three-letter-month deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(
      join(tmpdir(), 'stead-ledger-parse-year-first-hyphenated-mmm-'),
    );
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads a year-first hyphenated three-letter month date as midnight UTC', async () => {
    // Distinct from year-first hyphenated long-month
    // ("2026-December-01 00:00:00 GMT"), year-first slash-separated
    // three-letter-month ("2026/Dec/01 00:00:00 GMT"), day-first
    // hyphenated three-letter-month ("01-Dec-2026 00:00:00 GMT"), and
    // month-first hyphenated three-letter-month ("Dec-01-2026 00:00:00
    // GMT"). Some loggers emit "2026-Dec-01 00:00:00 GMT" (or UTC): year,
    // hyphens, a three-letter month, and a day, with no weekday or comma.
    // Requiring a full month name, day-first or month-first order,
    // slashes, a weekday, or ISO-8601 would skip those rows and leave
    // restored accounts in place. The later ISO entry is still replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"2026-Dec-01 00:00:00 GMT"}',
        '{"accountId":"user_2","deletedAt":"2026-Dec-01 00:00:00 UTC"}',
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
