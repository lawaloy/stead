import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger RFC 822 two-digit-year deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-parse-rfc822-two-digit-'));
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads a space-separated two-digit weekday date as midnight UTC instead of requiring hyphens or four digits', async () => {
    // Distinct from RFC 850 ("Tuesday, 01-Dec-26 00:00:00 GMT", full weekday
    // and hyphens), RFC 850 four-digit ("Tuesday, 01-Dec-2026 00:00:00 GMT"),
    // RFC 1123 ("Tue, 01 Dec 2026 00:00:00 GMT", four-digit year), and RFC
    // 822 without a weekday ("01 Dec 2026 00:00:00 GMT"). Mailers emit
    // "Tue, 01 Dec 26 00:00:00 GMT" (abbreviated weekday, spaces, two-digit
    // year). The two-digit year 26 must be 2026; a 1926 pivot would expire
    // the row immediately and skip replay after a restore. Requiring
    // hyphens, a four-digit year, or ISO-8601 would also skip those rows.
    // The later ISO entry is still replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"Tue, 01 Dec 26 00:00:00 GMT"}',
        '{"accountId":"user_2","deletedAt":"Tue, 01 Dec 26 00:00:00 UTC"}',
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
