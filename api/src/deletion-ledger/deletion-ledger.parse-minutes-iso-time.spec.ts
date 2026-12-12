import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger minutes-only ISO deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-parse-minutes-iso-'));
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads ISO timestamps reduced to minutes as midnight UTC instead of requiring seconds', async () => {
    // Distinct from date-only "2026-12-01", from hour-24 "T24:00:00Z", from
    // hours-only "+00" offsets, from named-zone "00:00:00 UTC", and from
    // full "T00:00:00.000Z". ISO 8601 reduced precision lets writers omit
    // seconds: "2026-12-01T00:00Z" and "2026-12-01T00:00+00:00". Requiring
    // seconds or a trailing Z would skip those rows and leave restored
    // accounts in place. +01:00 at 01:00 is the same instant as midnight
    // UTC. The later full ISO entry is still replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"2026-12-01T00:00Z"}',
        '{"accountId":"user_2","deletedAt":"2026-12-01T00:00+00:00"}',
        '{"accountId":"user_3","deletedAt":"2026-12-01T01:00+01:00"}',
        '{"accountId":"user_4","deletedAt":"2026-12-02T00:00:00.000Z"}',
        '',
      ].join('\n'),
    );

    await expect(ledger.readSince(new Date(0))).resolves.toEqual({
      entries: [
        { accountId: 'user_1', deletedAt: at('2026-12-01T00:00:00.000Z') },
        { accountId: 'user_2', deletedAt: at('2026-12-01T00:00:00.000Z') },
        { accountId: 'user_3', deletedAt: at('2026-12-01T00:00:00.000Z') },
        { accountId: 'user_4', deletedAt: at('2026-12-02T00:00:00.000Z') },
      ],
      unreadable: 0,
    });
  });
});
