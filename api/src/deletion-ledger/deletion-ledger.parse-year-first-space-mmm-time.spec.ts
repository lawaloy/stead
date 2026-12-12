import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger year-first space-separated three-letter-month deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(
      join(tmpdir(), 'stead-ledger-parse-year-first-space-mmm-'),
    );
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads a year-first space-separated three-letter month date as midnight UTC', async () => {
    // Distinct from year-first dotted three-letter-month
    // ("2026.Dec.01 00:00:00 GMT"), year-first hyphenated
    // three-letter-month ("2026-Dec-01 00:00:00 GMT"), year-first slash
    // three-letter-month ("2026/Dec/01 00:00:00 GMT"), RFC 822 without a
    // weekday ("01 Dec 2026 00:00:00 GMT", day-first spaces), and
    // month-first GMT ("Dec 01 2026 00:00:00 GMT"). Some loggers emit
    // "2026 Dec 01 00:00:00 GMT" (or UTC): year, spaces, a three-letter
    // month, and a day, with no weekday, comma, or punctuation between
    // fields. Requiring dots, hyphens, slashes, day-first or month-first
    // order, a weekday, or ISO-8601 would skip those rows and leave
    // restored accounts in place. The later ISO entry is still replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"2026 Dec 01 00:00:00 GMT"}',
        '{"accountId":"user_2","deletedAt":"2026 Dec 01 00:00:00 UTC"}',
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
