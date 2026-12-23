import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger RFC 850 four-digit-year deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-parse-rfc850-four-digit-'));
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads a hyphenated four-digit weekday cookie date as midnight UTC instead of requiring a two-digit year or spaces', async () => {
    // Distinct from RFC 850 ("Tuesday, 01-Dec-26 00:00:00 GMT", weekday and
    // two-digit year), hyphenated four-digit RFC 822 without a weekday
    // ("01-Dec-2026 00:00:00 GMT"), RFC 1123 ("Tue, 01 Dec 2026 00:00:00
    // GMT", spaces), and long-month GMT. Cookie and some HTTP/Java writers
    // emit Tuesday, 01-Dec-2026 00:00:00 GMT (hyphens, four-digit year,
    // weekday). Requiring RFC 850's two-digit year, RFC 1123's spaces, or
    // ISO-8601 would skip those rows and leave restored accounts in place.
    // The later ISO entry is still replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"Tuesday, 01-Dec-2026 00:00:00 GMT"}',
        '{"accountId":"user_2","deletedAt":"Tue, 01-Dec-2026 00:00:00 GMT"}',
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
