import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger slash-separated long-month deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-parse-slash-long-month-'));
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads a slash-separated long-month date as midnight UTC', async () => {
    // Distinct from hyphenated long-month without a weekday
    // ("01-December-2026 00:00:00 GMT"), day-first long-month with spaces
    // ("01 December 2026 00:00:00 GMT"), US-locale long-month ("December 01,
    // 2026 00:00:00 GMT", month first, comma), and slash-separated numeric
    // dates ("2026/12/01"). Java SimpleDateFormat dd/MMMM/yyyy and some
    // loggers emit "01/December/2026 00:00:00 GMT" (or UTC): slashes plus a
    // full month name and a four-digit year, with no weekday. Requiring
    // hyphens, spaces, a three-letter month, a comma, a weekday, or
    // ISO-8601 would skip those rows and leave restored accounts in place.
    // The later ISO entry is still replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"01/December/2026 00:00:00 GMT"}',
        '{"accountId":"user_2","deletedAt":"01/December/2026 00:00:00 UTC"}',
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
