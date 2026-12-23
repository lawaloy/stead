import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger array deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-parse-array-'));
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('counts array deletion times as unreadable', async () => {
    // Distinct from boolean, numeric, and null times. `new Date(['ISO'])`
    // ToPrimitives the array to that ISO string and is a real instant, so
    // accepting a JSON array would replay that account.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":["2026-12-01T00:00:00.000Z"]}',
        '{"accountId":"user_2","deletedAt":[]}',
        '{"accountId":"user_3","deletedAt":"2026-12-02T00:00:00.000Z"}',
        '',
      ].join('\n'),
    );

    await expect(ledger.readSince(new Date(0))).resolves.toEqual({
      entries: [
        { accountId: 'user_3', deletedAt: at('2026-12-02T00:00:00.000Z') },
      ],
      unreadable: 2,
    });
  });
});
