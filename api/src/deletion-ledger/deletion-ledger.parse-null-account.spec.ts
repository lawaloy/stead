import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger null and omitted account IDs', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-parse-null-account-'));
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('counts null and omitted account IDs as unreadable', async () => {
    // Distinct from array / numeric / boolean IDs and from an empty string.
    // String(null) is 'null', so dropping the typeof check would replay an
    // account named "null". An omitted key is undefined, which String()
    // turns into 'undefined'.
    writeFileSync(
      path,
      [
        '{"accountId":null,"deletedAt":"2026-12-01T00:00:00.000Z"}',
        '{"deletedAt":"2026-12-01T00:00:00.000Z"}',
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
