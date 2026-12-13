import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger asctime UTC+0000 deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-parse-asctime-utc-offset-'));
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads a space-padded asctime UTC+0000 date as midnight UTC', async () => {
    // Distinct from POSIX/JS Date.prototype.toString ("Tue Dec 01 2026
    // 00:00:00 GMT+0000 (Coordinated Universal Time)", year before time,
    // GMT prefix), zero-padded asctime UTC+0000 ("Tue Dec 01 00:00:00
    // UTC+0000 2026", zero-padded day), zero-padded asctime GMT+0000
    // ("Tue Dec 01 00:00:00 GMT+0000 2026", GMT prefix plus numeric
    // offset, zero-padded day), space-padded asctime numeric offset
    // ("Tue Dec  1 00:00:00 +0000 2026", no UTC/GMT prefix), space-
    // padded asctime named UTC/GMT ("Tue Dec  1 00:00:00 UTC 2026",
    // named zone, no numeric offset), and RFC 1123 ("Tue, 01 Dec 2026
    // 00:00:00 GMT", comma, day-month-year). POSIX ctime and some Java
    // SimpleDateFormat EEE MMM d HH:mm:ss z yyyy writers emit "Tue Dec
    //  1 00:00:00 UTC+0000 2026": weekday, space-padded single-digit
    // day, UTC prefix plus numeric offset, year at the end. Requiring a
    // zero-padded day, a GMT prefix, a named UTC zone without digits, a
    // colon-less +0000 with no UTC prefix, year-before-time order, a
    // comma, or ISO-8601 would skip those rows and leave restored
    // accounts in place. UTC+0100 is the same instant as the preceding
    // UTC+0000 midnight UTC. The later ISO entry is still replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"Tue Dec  1 00:00:00 UTC+0000 2026"}',
        '{"accountId":"user_2","deletedAt":"Tue Dec  1 01:00:00 UTC+0100 2026"}',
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
