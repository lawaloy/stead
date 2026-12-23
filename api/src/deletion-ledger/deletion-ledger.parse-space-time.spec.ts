import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger space-separated deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-parse-space-'));
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads a space-separated UTC instant instead of requiring the ISO T separator', async () => {
    // Distinct from date-only "2026-12-01" (UTC midnight, no time) and from
    // T-separated +00:00 / .000Z offsets. Some JSONL writers emit a space
    // before the time; requiring T would skip those rows and leave restored
    // accounts in place.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"2026-12-01 00:00:00.000Z"}',
        '{"accountId":"user_2","deletedAt":"2026-12-02T00:00:00.000Z"}',
        '',
      ].join('\n'),
    );

    await expect(ledger.readSince(new Date(0))).resolves.toEqual({
      entries: [
        { accountId: 'user_1', deletedAt: at('2026-12-01T00:00:00.000Z') },
        { accountId: 'user_2', deletedAt: at('2026-12-02T00:00:00.000Z') },
      ],
      unreadable: 0,
    });
  });
});
