import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger microsecond deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-parse-microseconds-'));
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads ISO timestamps with 6 and 9 fractional digits as midnight UTC', async () => {
    // Distinct from 3-digit .000Z, from 1-digit .0Z, from lowercase t/z, and
    // from hours-only +00. Java Instant and some Postgres timestamptz JSON
    // writers emit 2026-12-01T00:00:00.000000Z (microseconds) or 9-digit
    // nanoseconds. Requiring exactly 3 fractional digits would skip those
    // rows and leave restored accounts in place. The later 3-digit ISO entry
    // is still replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"2026-12-01T00:00:00.000000Z"}',
        '{"accountId":"user_2","deletedAt":"2026-12-01T00:00:00.000000000Z"}',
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
