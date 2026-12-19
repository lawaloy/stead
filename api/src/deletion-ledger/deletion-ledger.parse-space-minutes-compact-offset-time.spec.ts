import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger space-separated minutes-only compact-offset deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(
      join(tmpdir(), 'stead-ledger-parse-space-minutes-compact-offset-'),
    );
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads a space-separated minutes-only compact offset as midnight UTC', async () => {
    // Distinct from space-separated minutes hours-only "2026-12-01
    // 00:00+00", from space-separated minutes colon "2026-12-01
    // 00:00+00:00", from space-separated minutes Z "2026-12-01 00:00Z",
    // and from space-separated seconds compact "2026-12-01
    // 00:00:00+0000". Ruby Time#strftime and some Postgres timestamptz
    // writers emit a space instead of T, omit seconds, and omit the
    // colon in the offset: "2026-12-01 00:00+0000". Requiring T,
    // seconds, a trailing Z, ±HH, or ±HH:mm would skip those rows and
    // leave restored accounts in place. 01:00+0100 is the same instant
    // as midnight UTC. The later ISO entry is still replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"2026-12-01 00:00+0000"}',
        '{"accountId":"user_2","deletedAt":"2026-12-01 01:00+0100"}',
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
