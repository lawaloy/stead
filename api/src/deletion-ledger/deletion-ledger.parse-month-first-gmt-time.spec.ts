import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger month-first GMT deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-parse-month-first-gmt-'));
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads a month-first GMT/UTC date as midnight UTC instead of requiring day-first or ISO-8601', async () => {
    // Distinct from RFC 822 without a weekday ("01 Dec 2026 00:00:00 GMT",
    // day-month-year), long-month GMT ("01 December 2026 00:00:00 GMT",
    // day-first long month), JS Date.prototype.toString ("Tue Dec 01 2026
    // 00:00:00 GMT+0000 (...)", weekday and numeric GMT offset), asctime
    // (year at the end, space-padded day), RFC 1123, and RFC 850. Some
    // US-style loggers emit "Dec 01 2026 00:00:00 GMT" (or UTC): short
    // month, day, four-digit year, then GMT/UTC, with no weekday. Requiring
    // day-first order, a weekday, a numeric offset, or ISO-8601 would skip
    // those rows and leave restored accounts in place. The later ISO entry
    // is still replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"Dec 01 2026 00:00:00 GMT"}',
        '{"accountId":"user_2","deletedAt":"Dec 01 2026 00:00:00 UTC"}',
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
