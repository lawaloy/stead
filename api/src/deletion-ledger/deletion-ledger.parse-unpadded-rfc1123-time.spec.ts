import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger unpadded RFC 1123 deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-parse-unpadded-rfc1123-'));
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads an RFC 1123 date with an unpadded day as midnight UTC instead of requiring two digits', async () => {
    // Distinct from padded RFC 1123 ("Tue, 01 Dec 2026 00:00:00 GMT"), RFC
    // 822 without a weekday ("01 Dec 2026 00:00:00 GMT"), RFC 822 UT, RFC
    // 850 (hyphenated two-digit year), and long-month GMT. RFC 5322 allows
    // 1*2DIGIT for the day, and some HTTP/mail writers emit "Tue, 1 Dec
    // 2026 00:00:00 GMT" (or UTC) with a single-digit day. Requiring a
    // leading zero, omitting the weekday, or requiring ISO-8601 would skip
    // those rows and leave restored accounts in place. The later ISO entry
    // is still replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"Tue, 1 Dec 2026 00:00:00 GMT"}',
        '{"accountId":"user_2","deletedAt":"Tue, 1 Dec 2026 00:00:00 UTC"}',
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
