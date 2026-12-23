import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger expiry with unreadable lines', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-expire-unread-'));
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('drops expired and torn lines together and keeps later committed deletions', async () => {
    await ledger.append({
      accountId: 'expired',
      deletedAt: at('2026-12-01T00:00:00.000Z'),
    });
    await ledger.append({
      accountId: 'kept',
      deletedAt: at('2026-12-20T00:00:00.000Z'),
    });
    writeFileSync(path, '\n{"accountId":"torn","deleted', { flag: 'a' });

    await expect(
      ledger.expireBefore(at('2026-12-10T00:00:00.000Z')),
    ).resolves.toBe(1);

    await expect(ledger.readSince(new Date(0))).resolves.toEqual({
      entries: [
        { accountId: 'kept', deletedAt: at('2026-12-20T00:00:00.000Z') },
      ],
      unreadable: 0,
    });
  });
});
