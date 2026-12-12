import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger RFC 2822 numeric-offset deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-parse-rfc2822-offset-'));
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads an RFC 2822 numeric offset as midnight UTC instead of requiring GMT or ISO-8601', async () => {
    // Distinct from RFC 1123 ("Tue, 01 Dec 2026 00:00:00 GMT"), RFC 850
    // ("Tuesday, 01-Dec-26 00:00:00 GMT"), JS Date.prototype.toString
    // ("Tue Dec 01 2026 00:00:00 GMT+0000 (...)"), named-zone UTC/GMT, and
    // compact +0000. Mail and some Postgres writers emit
    // "Tue, 01 Dec 2026 00:00:00 +0000" (comma after weekday, day-month-year,
    // numeric offset without a GMT prefix). Requiring GMT or ISO-8601 would
    // skip those rows and leave restored accounts in place. +0100 is the
    // same instant as the preceding +0000 midnight UTC. The later ISO entry
    // is still replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"Tue, 01 Dec 2026 00:00:00 +0000"}',
        '{"accountId":"user_2","deletedAt":"Tue, 01 Dec 2026 01:00:00 +0100"}',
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
