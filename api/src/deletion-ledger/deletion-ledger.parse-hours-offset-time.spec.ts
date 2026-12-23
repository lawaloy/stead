import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger hours-only offset deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-parse-hours-offset-'));
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads an hours-only +00 offset as midnight UTC instead of requiring :mm', async () => {
    // Distinct from T-separated +00:00, space-separated +00:00, compact
    // +0000, and named-zone UTC/GMT. Postgres timestamptz emits
    // 2026-12-01 00:00:00+00 (hours only, no minutes). Requiring :mm, Z, or a
    // zone name would skip those rows and leave restored accounts in place.
    // +01 is the same instant as the preceding +00 midnight UTC. The later
    // ISO entry is still replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"2026-12-01 00:00:00+00"}',
        '{"accountId":"user_2","deletedAt":"2026-12-01 01:00:00+01"}',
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
