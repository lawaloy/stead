import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger space-separated minutes-only offset deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(
      join(tmpdir(), 'stead-ledger-parse-space-minutes-offset-'),
    );
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads a space-separated minutes-only colon offset as midnight UTC without seconds', async () => {
    // Distinct from T-separated minutes "2026-12-01T00:00+00:00", from
    // space-separated minutes Z "2026-12-01 00:00Z", from space-
    // separated seconds +00:00 "2026-12-01 00:00:00+00:00", from space
    // compact +0000 with seconds, and from hours-only +00. ISO 8601
    // reduced precision plus RFC 3339 colon offsets plus SQL datetime
    // emitters write a space instead of T and omit seconds:
    // "2026-12-01 00:00+00:00". Requiring T, seconds, a trailing Z, or
    // compact +0000 would skip those rows and leave restored accounts in
    // place. 01:00+01:00 is the same instant as midnight UTC. The later
    // ISO entry is still replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"2026-12-01 00:00+00:00"}',
        '{"accountId":"user_2","deletedAt":"2026-12-01 01:00+01:00"}',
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
