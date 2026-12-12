import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger RFC 1123 deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-parse-rfc1123-'));
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads HTTP-date timestamps as UTC instants instead of requiring ISO-8601', async () => {
    // Distinct from T-separated +00:00, compact +0000, space-separated .000Z,
    // and date-only ISO. S3 listings and HTTP logs write RFC 1123 / GMT;
    // requiring a trailing Z would skip those rows and leave restored
    // accounts in place. +0100 is the same instant as midnight UTC.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"Tue, 01 Dec 2026 00:00:00 GMT"}',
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
