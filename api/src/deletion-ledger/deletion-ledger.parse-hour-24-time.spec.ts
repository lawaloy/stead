import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger ISO hour-24 deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-parse-hour-24-'));
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads ISO 24:00:00 as the next midnight UTC instead of requiring hour 0–23', async () => {
    // Distinct from T-separated +00:00, hours-only +00, compact +0000,
    // named-zone UTC/GMT, RFC 3339 -00:00, and date-only 2026-12-01 (midnight
    // on that day). ISO 8601 allows hour 24 as the end of the calendar day:
    // 2026-12-01T24:00:00Z is 2026-12-02T00:00:00Z. Postgres and some
    // timestamptz writers emit 24:00 for “end of day”. Requiring hour 0–23
    // would skip those rows and leave restored accounts in place. The later
    // ISO entry is still replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"2026-12-01T24:00:00Z"}',
        '{"accountId":"user_2","deletedAt":"2026-12-01T24:00:00.000Z"}',
        '{"accountId":"user_3","deletedAt":"2026-12-03T00:00:00.000Z"}',
        '',
      ].join('\n'),
    );

    await expect(ledger.readSince(new Date(0))).resolves.toEqual({
      entries: [
        { accountId: 'user_1', deletedAt: at('2026-12-02T00:00:00.000Z') },
        { accountId: 'user_2', deletedAt: at('2026-12-02T00:00:00.000Z') },
        { accountId: 'user_3', deletedAt: at('2026-12-03T00:00:00.000Z') },
      ],
      unreadable: 0,
    });
  });
});
