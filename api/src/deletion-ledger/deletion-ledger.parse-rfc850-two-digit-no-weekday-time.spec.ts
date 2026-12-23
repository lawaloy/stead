import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger RFC 850 two-digit-year dates without a weekday', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(
      join(tmpdir(), 'stead-ledger-parse-rfc850-two-digit-no-weekday-'),
    );
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads a hyphenated two-digit date without a weekday as midnight UTC', async () => {
    // Distinct from RFC 850 with a weekday ("Tuesday, 01-Dec-26 00:00:00
    // GMT"), RFC 850 four-digit ("Tuesday, 01-Dec-2026 00:00:00 GMT"),
    // hyphenated four-digit RFC 822 without a weekday ("01-Dec-2026
    // 00:00:00 GMT"), and RFC 822 two-digit without a weekday ("01 Dec 26
    // 00:00:00 GMT", spaces). Cookie and some HTTP/Java writers omit the
    // weekday and still emit hyphens plus a two-digit year: "01-Dec-26
    // 00:00:00 GMT" (or UTC). The two-digit year 26 must be 2026; a 1926
    // pivot would expire the row immediately and skip replay after a
    // restore. Requiring a weekday, a four-digit year, spaces, or ISO-8601
    // would also skip those rows. The later ISO entry is still replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"01-Dec-26 00:00:00 GMT"}',
        '{"accountId":"user_2","deletedAt":"01-Dec-26 00:00:00 UTC"}',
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
