import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger RFC 822 two-digit-year dates without a weekday', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(
      join(tmpdir(), 'stead-ledger-parse-rfc822-two-digit-no-weekday-'),
    );
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads a space-separated two-digit date without a weekday as midnight UTC', async () => {
    // Distinct from RFC 822 two-digit with a weekday ("Tue, 01 Dec 26
    // 00:00:00 GMT"), RFC 822 four-digit without a weekday ("01 Dec 2026
    // 00:00:00 GMT"), RFC 850 ("Tuesday, 01-Dec-26 00:00:00 GMT", hyphens),
    // and RFC 1123 ("Tue, 01 Dec 2026 00:00:00 GMT"). Mailers omit the
    // weekday and still emit a two-digit year: "01 Dec 26 00:00:00 GMT"
    // (or UTC). The two-digit year 26 must be 2026; a 1926 pivot would
    // expire the row immediately and skip replay after a restore. Requiring
    // a weekday, a four-digit year, hyphens, or ISO-8601 would also skip
    // those rows. The later ISO entry is still replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"01 Dec 26 00:00:00 GMT"}',
        '{"accountId":"user_2","deletedAt":"01 Dec 26 00:00:00 UTC"}',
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
