import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger unix-timestamp string deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-parse-unix-string-'));
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('counts digit-string unix times as unreadable instead of as ISO instants', async () => {
    // Distinct from a JSON number (typeof number, already unreadable) and
    // from invalid ISO text. new Date(1733011200000) is 2024-12-01 UTC;
    // new Date('1733011200000') is Invalid Date. A stringified millis value
    // must not replay that account, and a later ISO entry still must.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"1733011200000"}',
        '{"accountId":"user_2","deletedAt":"2026-12-02T00:00:00.000Z"}',
        '',
      ].join('\n'),
    );

    await expect(ledger.readSince(new Date(0))).resolves.toEqual({
      entries: [
        { accountId: 'user_2', deletedAt: at('2026-12-02T00:00:00.000Z') },
      ],
      unreadable: 1,
    });
  });
});
