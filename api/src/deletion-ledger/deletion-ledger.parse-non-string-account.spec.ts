import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger non-string account IDs', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-parse-account-'));
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('counts array, numeric, and boolean account IDs as unreadable', async () => {
    // Distinct from an empty string ID and from non-string deletion times.
    // String(['user_1']) is 'user_1', so accepting a JSON array would replay
    // that account. Numeric and boolean IDs similarly coerce to '42' / 'true'.
    writeFileSync(
      path,
      [
        '{"accountId":["user_1"],"deletedAt":"2026-12-01T00:00:00.000Z"}',
        '{"accountId":42,"deletedAt":"2026-12-01T00:00:00.000Z"}',
        '{"accountId":true,"deletedAt":"2026-12-01T00:00:00.000Z"}',
        '{"accountId":"user_3","deletedAt":"2026-12-02T00:00:00.000Z"}',
        '',
      ].join('\n'),
    );

    await expect(ledger.readSince(new Date(0))).resolves.toEqual({
      entries: [
        { accountId: 'user_3', deletedAt: at('2026-12-02T00:00:00.000Z') },
      ],
      unreadable: 3,
    });
  });
});
