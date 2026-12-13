import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger day-first dotted three-letter-month deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-parse-dotted-mmm-'));
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads a day-first dotted three-letter month date as midnight UTC', async () => {
    // Distinct from day-first dotted long-month ("01.December.2026
    // 00:00:00 GMT"), numeric dotted dates ("2026.12.01"), day-first
    // hyphenated three-letter-month ("01-Dec-2026 00:00:00 GMT"),
    // day-first slash-separated three-letter-month ("01/Dec/2026
    // 00:00:00 GMT"), year-first dotted three-letter-month
    // ("2026.Dec.01 00:00:00 GMT"), and month-first dotted
    // three-letter-month ("Dec.01.2026 00:00:00 GMT"). Java
    // SimpleDateFormat dd.MMM.yyyy and some European loggers emit
    // "01.Dec.2026 00:00:00 GMT" (or UTC): day, dots, a three-letter
    // month, and a four-digit year, with no weekday. Requiring a full
    // month name, hyphens, slashes, a numeric month, year-first or
    // month-first order, a weekday, or ISO-8601 would skip those rows
    // and leave restored accounts in place. The later ISO entry is
    // still replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"01.Dec.2026 00:00:00 GMT"}',
        '{"accountId":"user_2","deletedAt":"01.Dec.2026 00:00:00 UTC"}',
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
