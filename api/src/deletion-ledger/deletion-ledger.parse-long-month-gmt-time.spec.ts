import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger long-month GMT deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-parse-long-month-gmt-'));
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads a day-first long month GMT/UTC date as midnight UTC instead of requiring ISO-8601', async () => {
    // Distinct from RFC 1123 ("Tue, 01 Dec 2026 00:00:00 GMT", weekday and
    // abbreviated month), RFC 822 UT, RFC 850 (hyphenated two-digit year),
    // named-zone "2026-12-01 00:00:00 UTC", and JS Date.prototype.toString.
    // Java SimpleDateFormat and some mailers emit "01 December 2026
    // 00:00:00 GMT" (or UTC) with no weekday. Requiring a comma-weekday,
    // a three-letter month, or ISO-8601 would skip those rows and leave
    // restored accounts in place. The later ISO entry is still replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"01 December 2026 00:00:00 GMT"}',
        '{"accountId":"user_2","deletedAt":"01 December 2026 00:00:00 UTC"}',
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
