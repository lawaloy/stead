import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger space-separated offset deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-parse-space-offset-'));
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads a space-separated offset instant instead of requiring T or a trailing Z', async () => {
    // Distinct from space-separated UTC with a trailing Z and from T-separated
    // +00:00 / +01:00. Some JSONL writers emit a space before an offset time;
    // requiring T or .000Z would skip those rows and leave restored accounts
    // in place. +01:00 is the same instant as the preceding +00:00 midnight UTC.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"2026-12-01 00:00:00+00:00"}',
        '{"accountId":"user_2","deletedAt":"2026-12-01 01:00:00+01:00"}',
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
