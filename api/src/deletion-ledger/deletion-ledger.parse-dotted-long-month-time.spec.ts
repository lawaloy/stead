import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger day-first dotted long-month deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-parse-dotted-long-month-'));
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads a day-first dotted long-month date as midnight UTC', async () => {
    // Distinct from year-first dotted long-month ("2026.December.01
    // 00:00:00 GMT"), numeric dotted dates ("2026.12.01"), hyphenated
    // long-month without a weekday ("01-December-2026 00:00:00 GMT"), and
    // slash-separated long-month ("01/December/2026 00:00:00 GMT"). Java
    // SimpleDateFormat dd.MMMM.yyyy and some European loggers emit
    // "01.December.2026 00:00:00 GMT" (or UTC): day, dots, a full month
    // name, and a four-digit year, with no weekday. Requiring year-first
    // order, hyphens, slashes, a numeric month, a three-letter month, a
    // weekday, or ISO-8601 would skip those rows and leave restored
    // accounts in place. The later ISO entry is still replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"01.December.2026 00:00:00 GMT"}',
        '{"accountId":"user_2","deletedAt":"01.December.2026 00:00:00 UTC"}',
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
