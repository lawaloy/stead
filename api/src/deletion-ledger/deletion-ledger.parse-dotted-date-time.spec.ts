import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger dotted deletion dates', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-parse-dotted-date-'));
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('uses the UTC cutoff for replay and expiry across a daylight-saving gap', async () => {
    const cutoff = at('2026-03-08T02:30:00.123Z');
    writeFileSync(
      path,
      [
        '{"accountId":"before","deletedAt":"2026/03/08 02:30:00.122"}',
        '{"accountId":"at","deletedAt":"2026.03.08 02:30:00.123"}',
        '{"accountId":"after","deletedAt":"2026/03/08 04:30:00.124 +0200"}',
      ].join('\n'),
    );
    const retained = {
      entries: [
        { accountId: 'at', deletedAt: cutoff },
        { accountId: 'after', deletedAt: at('2026-03-08T02:30:00.124Z') },
      ],
      unreadable: 0,
    };
    await expect(ledger.readSince(cutoff)).resolves.toEqual(retained);
    await expect(ledger.expireBefore(cutoff)).resolves.toBe(1);
    await expect(ledger.readSince(new Date(0))).resolves.toEqual(retained);
  });

  it('reads a dotted year-month-day date as midnight UTC instead of requiring hyphens or slashes', async () => {
    // Distinct from ISO date-only "2026-12-01", slash-separated
    // "2026/12/01", and space-separated "2026-12-01 00:00:00 UTC". Java
    // SimpleDateFormat yyyy.MM.dd and some European loggers emit
    // "2026.12.01" (or with a time). Requiring hyphens or slashes would skip
    // those rows and leave restored accounts in place. The later ISO entry
    // is still replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"2026.12.01"}',
        '{"accountId":"user_2","deletedAt":"2026.12.01 00:00:00"}',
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
