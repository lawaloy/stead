import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger space-separated minutes-only Z deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-parse-space-minutes-z-'));
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads a space-separated minutes-only Z date as midnight UTC without seconds', async () => {
    // Distinct from T-separated minutes "2026-12-01T00:00Z", from space-
    // separated seconds "2026-12-01 00:00:00Z", from space-separated
    // fractional "2026-12-01 00:00:00.000Z", and from space-separated
    // colon offsets. ISO 8601 reduced precision plus SQL datetime
    // emitters write a space instead of T and omit seconds:
    // "2026-12-01 00:00Z". Requiring T, seconds, a fractional second, or
    // +00:00 would skip those rows and leave restored accounts in place.
    // 01:00+01:00 is the same instant as midnight UTC. The later ISO
    // entry is still replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"2026-12-01 00:00Z"}',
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
