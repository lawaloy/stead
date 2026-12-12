import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger JavaScript Date string deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-parse-js-date-string-'));
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads Date.prototype.toString output as midnight UTC instead of requiring ISO-8601', async () => {
    // Distinct from RFC 1123 ("Tue, 01 Dec 2026 00:00:00 GMT", comma after
    // the weekday, day-month-year) and RFC 850 ("Tuesday, 01-Dec-26
    // 00:00:00 GMT"). Date.prototype.toString and some Node loggers emit
    // "Tue Dec 01 2026 00:00:00 GMT+0000 (Coordinated Universal Time)"
    // (month-day-year, numeric GMT offset, parenthetical zone). Requiring
    // ISO-8601 would skip those rows and leave restored accounts in place.
    // The later ISO entry is still replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"Tue Dec 01 2026 00:00:00 GMT+0000 (Coordinated Universal Time)"}',
        '{"accountId":"user_2","deletedAt":"Tue Dec 01 2026 01:00:00 GMT+0100 (Central European Standard Time)"}',
        '{"accountId":"user_3","deletedAt":"2026-12-03T00:00:00.000Z"}',
        '',
      ].join('\n'),
    );

    await expect(ledger.readSince(new Date(0))).resolves.toEqual({
      entries: [
        { accountId: 'user_1', deletedAt: at('2026-12-01T00:00:00.000Z') },
        { accountId: 'user_2', deletedAt: at('2026-12-01T00:00:00.000Z') },
        { accountId: 'user_3', deletedAt: at('2026-12-03T00:00:00.000Z') },
      ],
      unreadable: 0,
    });
  });
});
