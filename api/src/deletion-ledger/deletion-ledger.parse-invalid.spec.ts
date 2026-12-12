import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger invalid committed-looking lines', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-parse-'));
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('counts empty account IDs and invalid deletion times as unreadable', async () => {
    // Distinct from torn JSON and a non-string accountId. Replay would call
    // erase with "" or sort NaN dates if these parsed as entries.
    writeFileSync(
      path,
      [
        '{"accountId":"","deletedAt":"2026-12-01T00:00:00.000Z"}',
        '{"accountId":"user_1","deletedAt":"not-a-date"}',
        '{"accountId":"user_2","deletedAt":"2026-12-02T00:00:00.000Z"}',
        '',
      ].join('\n'),
    );

    await expect(ledger.readSince(new Date(0))).resolves.toEqual({
      entries: [
        { accountId: 'user_2', deletedAt: at('2026-12-02T00:00:00.000Z') },
      ],
      unreadable: 2,
    });
  });
});
