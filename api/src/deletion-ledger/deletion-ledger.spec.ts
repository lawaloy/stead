import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-'));
    path = join(dir, 'nested', 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads nothing before the first deletion', async () => {
    await expect(ledger.readSince(at('2026-01-01T00:00:00Z'))).resolves.toEqual(
      { entries: [], unreadable: 0 },
    );
    await expect(ledger.expireBefore(new Date())).resolves.toBe(0);
  });

  it('appends only the account ID and time, and reads entries at or after a time', async () => {
    await ledger.append({
      accountId: 'user_b',
      deletedAt: at('2026-12-02T00:00:00.000Z'),
    });
    await ledger.append({
      accountId: 'user_a',
      deletedAt: at('2026-12-01T00:00:00.000Z'),
    });
    await ledger.append({
      accountId: 'user_c',
      deletedAt: at('2026-12-03T00:00:00.000Z'),
    });

    const records = readFileSync(path, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as Record<string, unknown>);
    expect(records).toHaveLength(3);
    for (const record of records)
      expect(Object.keys(record).sort()).toEqual(['accountId', 'deletedAt']);

    await expect(
      ledger.readSince(at('2026-12-02T00:00:00.000Z')),
    ).resolves.toEqual({
      entries: [
        { accountId: 'user_b', deletedAt: at('2026-12-02T00:00:00.000Z') },
        { accountId: 'user_c', deletedAt: at('2026-12-03T00:00:00.000Z') },
      ],
      unreadable: 0,
    });
  });

  it('serializes concurrent appends without losing entries', async () => {
    await Promise.all(
      Array.from({ length: 25 }, (_, index) =>
        ledger.append({
          accountId: `user_${index}`,
          deletedAt: new Date(Date.UTC(2026, 11, 1, 0, index)),
        }),
      ),
    );

    const { entries } = await ledger.readSince(at('2026-01-01T00:00:00Z'));
    expect(entries.map((entry) => entry.accountId)).toEqual(
      Array.from({ length: 25 }, (_, index) => `user_${index}`),
    );
  });

  it('expires entries older than the cutoff and keeps the rest', async () => {
    for (const [accountId, day] of [
      ['old_1', 1],
      ['old_2', 2],
      ['kept', 20],
    ] as const)
      await ledger.append({
        accountId,
        deletedAt: new Date(Date.UTC(2026, 10, day)),
      });

    await expect(
      ledger.expireBefore(new Date(Date.UTC(2026, 10, 10))),
    ).resolves.toBe(2);
    await expect(
      ledger.expireBefore(new Date(Date.UTC(2026, 10, 10))),
    ).resolves.toBe(0);
    const { entries } = await ledger.readSince(new Date(0));
    expect(entries.map((entry) => entry.accountId)).toEqual(['kept']);
    await ledger.append({ accountId: 'after', deletedAt: new Date() });
    expect(
      (await ledger.readSince(new Date(0))).entries.map((e) => e.accountId),
    ).toEqual(['kept', 'after']);
  });

  it('counts a torn write as unreadable without corrupting the next entry', async () => {
    await ledger.append({
      accountId: 'before',
      deletedAt: at('2026-12-01T00:00:00.000Z'),
    });
    writeFileSync(path, '{"accountId":"torn","deleted', { flag: 'a' });
    await ledger.append({
      accountId: 'after',
      deletedAt: at('2026-12-02T00:00:00.000Z'),
    });
    writeFileSync(path, '\n{"accountId":42,"deletedAt":"nope"}\n', {
      flag: 'a',
    });

    const read = await ledger.readSince(new Date(0));
    expect(read.entries.map((entry) => entry.accountId)).toEqual([
      'before',
      'after',
    ]);
    expect(read.unreadable).toBe(2);

    // Expiry rewrites the file without the unreadable lines.
    await expect(ledger.expireBefore(new Date(0))).resolves.toBe(0);
    await expect(ledger.readSince(new Date(0))).resolves.toMatchObject({
      unreadable: 0,
    });
  });

  it('rejects when the entry cannot be stored', async () => {
    const blocked = new FileDeletionLedger(dir); // a directory, not a file
    await expect(
      blocked.append({ accountId: 'user_1', deletedAt: new Date() }),
    ).rejects.toThrow();
    await expect(blocked.readSince(new Date(0))).rejects.toThrow();
    // A failed operation does not block the ones queued after it.
    await ledger.append({ accountId: 'user_2', deletedAt: new Date() });
  });

  it.each([
    [{ accountId: '', deletedAt: new Date() }],
    [{ accountId: 'user_1', deletedAt: new Date('nope') }],
  ])('rejects an invalid entry %#', async (entry) => {
    await expect(ledger.append(entry)).rejects.toThrow(/Deletion ledger needs/);
  });
});
