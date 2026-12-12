import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger expiry rewrite failure', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-expire-'));
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('keeps committed entries and later expiry after a rewrite cannot open', async () => {
    await ledger.append({
      accountId: 'kept',
      deletedAt: at('2026-12-01T00:00:00.000Z'),
    });
    const temporary = `${path}.${process.pid}.tmp`;
    mkdirSync(temporary);

    await expect(
      ledger.expireBefore(at('2026-12-02T00:00:00.000Z')),
    ).rejects.toThrow();

    await expect(ledger.readSince(new Date(0))).resolves.toEqual({
      entries: [
        { accountId: 'kept', deletedAt: at('2026-12-01T00:00:00.000Z') },
      ],
      unreadable: 0,
    });

    rmSync(temporary, { recursive: true });

    await expect(
      ledger.expireBefore(at('2026-12-02T00:00:00.000Z')),
    ).resolves.toBe(1);
    await expect(ledger.readSince(new Date(0))).resolves.toEqual({
      entries: [],
      unreadable: 0,
    });
  });
});
