import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger hyphenated four-digit RFC 822 deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-parse-hyphenated-rfc822-'));
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads a hyphenated four-digit day-month-year as midnight UTC instead of requiring spaces or a two-digit year', async () => {
    // Distinct from RFC 850 ("Tuesday, 01-Dec-26 00:00:00 GMT", weekday and
    // two-digit year), RFC 822 without a weekday ("01 Dec 2026 00:00:00
    // GMT", spaces), long-month GMT ("01 December 2026 00:00:00 GMT"), and
    // dotted "2026.12.01". Oracle NLS_DATE_FORMAT and some Access/CSV
    // writers emit 01-Dec-2026 00:00:00 GMT (hyphens, four-digit year, no
    // weekday). Requiring spaces, a weekday, a two-digit year, or ISO-8601
    // would skip those rows and leave restored accounts in place. The later
    // ISO entry is still replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"01-Dec-2026 00:00:00 GMT"}',
        '{"accountId":"user_2","deletedAt":"01-Dec-2026 00:00:00 UTC"}',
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
