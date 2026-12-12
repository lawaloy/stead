import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger RFC 822 numeric-offset deletion times without a weekday', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(
      join(tmpdir(), 'stead-ledger-parse-rfc822-numeric-offset-'),
    );
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads an RFC 822 date with a numeric offset and no weekday as midnight UTC', async () => {
    // Distinct from RFC 822 without a weekday that names GMT/UTC ("01 Dec
    // 2026 00:00:00 GMT"), from RFC 2822 ("Tue, 01 Dec 2026 00:00:00 +0000",
    // weekday and comma), and from compact ISO +0000. Mailers often omit the
    // weekday and still emit a numeric offset: "01 Dec 2026 00:00:00 +0000".
    // Requiring a weekday, a GMT token, or ISO-8601 would skip those rows
    // and leave restored accounts in place. +0100 is the same instant as
    // midnight UTC. The later ISO entry is still replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"01 Dec 2026 00:00:00 +0000"}',
        '{"accountId":"user_2","deletedAt":"01 Dec 2026 01:00:00 +0100"}',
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
