import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger exclusive recovery', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-excl-'));
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('runs a later operation after an exclusive failure on the same ledger', async () => {
    const path = join(dir, 'deletion-ledger.jsonl');
    const ledger = new FileDeletionLedger(path);
    mkdirSync(path);

    await expect(
      ledger.append({ accountId: 'user_1', deletedAt: new Date() }),
    ).rejects.toThrow();

    rmSync(path, { recursive: true });

    await ledger.append({
      accountId: 'user_2',
      deletedAt: new Date('2026-12-12T00:00:00.000Z'),
    });
    await expect(ledger.readSince(new Date(0))).resolves.toEqual({
      entries: [
        {
          accountId: 'user_2',
          deletedAt: new Date('2026-12-12T00:00:00.000Z'),
        },
      ],
      unreadable: 0,
    });
  });
});
