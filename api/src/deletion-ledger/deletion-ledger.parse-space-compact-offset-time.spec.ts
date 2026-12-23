import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger space-separated compact-offset deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(
      join(tmpdir(), 'stead-ledger-parse-space-compact-offset-'),
    );
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads a space-separated colon-less offset as midnight UTC instead of requiring T or :mm', async () => {
    // Distinct from T-separated compact +0000, space-separated +00:00,
    // hours-only +00, and named-zone UTC/GMT. Ruby Time#strftime and some
    // Postgres writers emit 2026-12-01 00:00:00+0000 (space separator, no
    // colon in the offset). Requiring T or ±HH:mm would skip those rows and
    // leave restored accounts in place. +0100 is the same instant as the
    // preceding +0000 midnight UTC. The later ISO entry is still replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"2026-12-01 00:00:00+0000"}',
        '{"accountId":"user_2","deletedAt":"2026-12-01 01:00:00+0100"}',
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
