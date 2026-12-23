import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger RFC 850 four-digit-year dates without a weekday', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(
      join(tmpdir(), 'stead-ledger-parse-rfc850-four-digit-no-weekday-'),
    );
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads a hyphenated four-digit date without a weekday as midnight UTC', async () => {
    // Distinct from RFC 850 four-digit with a weekday ("Tuesday,
    // 01-Dec-2026 00:00:00 GMT"), RFC 850 two-digit without a weekday
    // ("01-Dec-26 00:00:00 GMT"), RFC 822 four-digit without a weekday
    // ("01 Dec 2026 00:00:00 GMT", spaces), and RFC 822 two-digit without
    // a weekday. Cookie and some HTTP/Java writers omit the weekday and
    // still emit hyphens plus a four-digit year: "01-Dec-2026 00:00:00
    // GMT" (or UTC). Requiring a weekday, a two-digit year, spaces, or
    // ISO-8601 would skip those rows and leave restored accounts in
    // place. The later ISO entry is still replayed.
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
