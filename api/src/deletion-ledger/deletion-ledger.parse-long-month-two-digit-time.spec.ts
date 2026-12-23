import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger long-month two-digit-year deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;

  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(
      join(tmpdir(), 'stead-ledger-parse-long-month-two-digit-'),
    );
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads a day-first long month two-digit date as midnight UTC', async () => {
    // Distinct from long-month four-digit ("01 December 2026 00:00:00
    // GMT"), RFC 850 two-digit with a weekday ("Tuesday, 01-Dec-26
    // 00:00:00 GMT", short month and hyphens), RFC 850 two-digit without
    // a weekday ("01-Dec-26 00:00:00 GMT"), and RFC 822 two-digit without
    // a weekday ("01 Dec 26 00:00:00 GMT", short month and spaces). Java
    // SimpleDateFormat dd MMMM yy and some mailers emit "01 December 26
    // 00:00:00 GMT" (or UTC): long month, two-digit year, no weekday. The
    // two-digit year 26 must be 2026; a 1926 pivot would expire the row
    // immediately and skip replay after a restore. Requiring a four-digit
    // year, a three-letter month, a weekday, or ISO-8601 would also skip
    // those rows. The later ISO entry is still replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"01 December 26 00:00:00 GMT"}',
        '{"accountId":"user_2","deletedAt":"01 December 26 00:00:00 UTC"}',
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
