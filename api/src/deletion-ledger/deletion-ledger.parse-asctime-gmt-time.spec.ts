import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger asctime GMT deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-parse-asctime-gmt-'));
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads an asctime GMT timestamp as midnight UTC instead of requiring ISO-8601', async () => {
    // Distinct from asctime numeric offset ("Tue Dec  1 00:00:00 +0000
    // 2026"), RFC 1123 ("Tue, 01 Dec 2026 00:00:00 GMT", comma after the
    // weekday, day-month-year), JS Date.prototype.toString ("Tue Dec 01
    // 2026 00:00:00 GMT+0000 (...)", zero-padded day, year before time,
    // GMT prefix plus numeric offset), and month-first GMT without a
    // weekday ("Dec 01 2026 00:00:00 GMT"). POSIX ctime and some syslog
    // writers emit "Tue Dec  1 00:00:00 GMT 2026" (or UTC): month-day,
    // space-padded day, named GMT/UTC zone, year at the end. Requiring a
    // numeric offset, a comma, a zero-padded day, year-before-time order,
    // or ISO-8601 would skip those rows and leave restored accounts in
    // place. The later ISO entry is still replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"Tue Dec  1 00:00:00 GMT 2026"}',
        '{"accountId":"user_2","deletedAt":"Tue Dec  1 00:00:00 UTC 2026"}',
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
