import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDeletionLedger } from './deletion-ledger';

describe('FileDeletionLedger RFC 822 UT deletion times', () => {
  let dir: string;
  let path: string;
  let ledger: FileDeletionLedger;
  const at = (iso: string) => new Date(iso);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stead-ledger-parse-rfc822-ut-'));
    path = join(dir, 'deletion-ledger.jsonl');
    ledger = new FileDeletionLedger(path);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads an RFC 822 UT / military-Z date as midnight UTC instead of requiring GMT or ISO-8601', async () => {
    // Distinct from RFC 1123 GMT ("Tue, 01 Dec 2026 00:00:00 GMT"), RFC 2822
    // numeric offset ("Tue, 01 Dec 2026 00:00:00 +0000"), RFC 850, asctime
    // +0000, JS Date.prototype.toString GMT+0000, and named-zone UTC/GMT.
    // RFC 822's original timezone token is UT (Universal Time); some mail
    // and logger writers also emit military Z (Zulu). Requiring GMT, a
    // numeric offset, or ISO-8601 would skip those rows and leave restored
    // accounts in place. The later ISO entry is still replayed.
    writeFileSync(
      path,
      [
        '{"accountId":"user_1","deletedAt":"Tue, 01 Dec 2026 00:00:00 UT"}',
        '{"accountId":"user_2","deletedAt":"Tue, 01 Dec 2026 00:00:00 Z"}',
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
