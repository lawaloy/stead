import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger zero-padded asctime GMT+0000 deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(
      join(tmpdir(), 'stead-ledger-parse-zero-padded-asctime-gmt-offset-'),
    );
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads a zero-padded asctime GMT+0000 date as midnight UTC', async () => {
    // Distinct from POSIX/JS Date.prototype.toString ("Tue Dec 01 2026
    // 00:00:00 GMT+0000 (Coordinated Universal Time)", year before time,
    // parenthetical zone), zero-padded asctime numeric offset ("Tue Dec
    // 01 00:00:00 +0000 2026", no GMT prefix), zero-padded asctime GMT
    // ("Tue Dec 01 00:00:00 GMT 2026", named zone, no numeric offset),
    // and RFC 1123 ("Tue, 01 Dec 2026 00:00:00 GMT", comma, day-month-
    // year). Some Java SimpleDateFormat EEE MMM dd HH:mm:ss z yyyy
    // writers and Rhino/Nashorn Date.toString variants emit "Tue Dec 01
    // 00:00:00 GMT+0000 2026": weekday, zero-padded day, GMT prefix plus
    // numeric offset, year at the end. Requiring year-before-time order,
    // a named GMT/UTC zone without digits, a colon-less +0000 with no
    // GMT prefix, a comma, or ISO-8601 would skip those rows and leave
    // restored accounts in place. GMT+0100 is the same instant as the
    // preceding GMT+0000 midnight UTC. The later ISO entry is still
    // replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"Tue Dec 01 00:00:00 GMT+0000 2026"}',
        '{"accountId":"user_2","deletedAt":"Tue Dec 01 01:00:00 GMT+0100 2026"}',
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
