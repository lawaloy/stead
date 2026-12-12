import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger RFC 822 dates without a weekday', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-parse-rfc822-no-weekday-'));
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads an RFC 822 date without a weekday as midnight UTC instead of requiring RFC 1123', async () => {
    // Distinct from RFC 1123 ("Tue, 01 Dec 2026 00:00:00 GMT", weekday and
    // comma), RFC 822 UT ("Tue, 01 Dec 2026 00:00:00 UT"), RFC 850
    // (hyphenated two-digit year), long-month GMT ("01 December 2026
    // 00:00:00 GMT"), and asctime. Mailers and loggers often omit the
    // weekday: "01 Dec 2026 00:00:00 GMT" (or UTC). Requiring a weekday,
    // a comma, a long month, or ISO-8601 would skip those rows and leave
    // restored accounts in place. The later ISO entry is still replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"01 Dec 2026 00:00:00 GMT"}',
        '{"accountId":"user_2","deletedAt":"01 Dec 2026 00:00:00 UTC"}',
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
