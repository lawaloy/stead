import { mkdir, open, readFile, rename, rm } from 'node:fs/promises';
import { dirname } from 'node:path';

export const DELETION_LEDGER = Symbol('DELETION_LEDGER');
export const DEFAULT_DELETION_LEDGER_PATH = 'var/deletion-ledger.jsonl';

/** Only the internal account ID and when it was deleted: no personal data. */
export type DeletionLedgerEntry = { accountId: string; deletedAt: Date };

export type DeletionLedgerRead = {
  /** Oldest first. */
  entries: DeletionLedgerEntry[];
  /** Records that could not be parsed, such as a write torn by a crash. */
  unreadable: number;
};

/**
 * Account deletions recorded outside the main database, so that a database
 * restore can re-apply deletions made after the backup was taken.
 *
 * Every operation works on whole entries keyed by deletion time, so an
 * S3-compatible implementation can store one object per entry (key
 * `<deletedAt ISO>-<accountId>`), read with a prefix listing, and expire with
 * a bucket lifecycle rule. That shape needs no read-modify-write, which also
 * makes it safe for several API instances.
 */
export interface DeletionLedger {
  /** Durably records a deletion. Rejects when the entry was not stored. */
  append(entry: DeletionLedgerEntry): Promise<void>;
  /** Entries deleted at or after `since`. */
  readSince(since: Date): Promise<DeletionLedgerRead>;
  /** Removes entries deleted before `cutoff` and returns how many. */
  expireBefore(cutoff: Date): Promise<number>;
}

const isValidDate = (value: Date) =>
  value instanceof Date && !Number.isNaN(value.getTime());

// Legacy numeric ledger dates without an offset represent UTC, even on a
// restore host whose local clock crosses a daylight-saving transition.
const legacyUtcDate =
  /^\d{4}([/.])\d{1,2}\1\d{1,2}(?:\s+\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?)?$/;

function parseLine(line: string): DeletionLedgerEntry | null {
  try {
    const value = JSON.parse(line) as {
      accountId?: unknown;
      deletedAt?: unknown;
    };
    if (typeof value.accountId !== 'string' || !value.accountId) return null;
    if (typeof value.deletedAt !== 'string') return null;
    const timestamp = value.deletedAt.trim();
    const deletedAt = new Date(
      legacyUtcDate.test(timestamp) ? `${timestamp} UTC` : value.deletedAt,
    );
    return isValidDate(deletedAt)
      ? { accountId: value.accountId, deletedAt }
      : null;
  } catch {
    return null;
  }
}

/**
 * Append-only JSON Lines file, one `{accountId, deletedAt}` record per line.
 * Each append is flushed to disk before it resolves. Operations are
 * serialized within the process; expiry rewrites the file atomically through
 * a temporary file and rename, so the file is for a single API instance (or
 * a single writer). Several instances need the S3-compatible implementation.
 */
export class FileDeletionLedger implements DeletionLedger {
  private tail: Promise<unknown> = Promise.resolve();

  constructor(readonly path: string) {}

  append(entry: DeletionLedgerEntry): Promise<void> {
    if (typeof entry.accountId !== 'string' || !entry.accountId)
      return Promise.reject(new Error('Deletion ledger needs an account ID'));
    if (!isValidDate(entry.deletedAt))
      return Promise.reject(new Error('Deletion ledger needs a valid time'));
    // Leading newline: a line torn by a crash cannot merge with this one.
    const line = `\n${JSON.stringify({
      accountId: entry.accountId,
      deletedAt: entry.deletedAt.toISOString(),
    })}\n`;
    return this.exclusive(async () => {
      await mkdir(dirname(this.path), { recursive: true, mode: 0o700 });
      const handle = await open(this.path, 'a', 0o600);
      try {
        await handle.appendFile(line, 'utf8');
        await handle.sync();
      } finally {
        await handle.close();
      }
    });
  }

  readSince(since: Date): Promise<DeletionLedgerRead> {
    return this.exclusive(async () => {
      const { entries, unreadable } = await this.readAll();
      return {
        entries: entries.filter(
          (entry) => entry.deletedAt.getTime() >= since.getTime(),
        ),
        unreadable,
      };
    });
  }

  expireBefore(cutoff: Date): Promise<number> {
    return this.exclusive(async () => {
      const { entries, unreadable } = await this.readAll();
      const kept = entries.filter(
        (entry) => entry.deletedAt.getTime() >= cutoff.getTime(),
      );
      const removed = entries.length - kept.length;
      // Unreadable lines are dropped on rewrite; they never held a committed
      // deletion (see readAll).
      if (removed === 0 && unreadable === 0) return 0;
      const temporary = `${this.path}.${process.pid}.tmp`;
      const handle = await open(temporary, 'w', 0o600);
      try {
        await handle.writeFile(
          kept
            .map(
              (entry) =>
                `${JSON.stringify({
                  accountId: entry.accountId,
                  deletedAt: entry.deletedAt.toISOString(),
                })}\n`,
            )
            .join(''),
          'utf8',
        );
        await handle.sync();
      } catch (error: unknown) {
        await handle.close();
        await rm(temporary, { force: true });
        throw error;
      }
      await handle.close();
      await rename(temporary, this.path);
      return removed;
    });
  }

  /**
   * A line fails to parse only when its append was interrupted. The append
   * runs inside the deletion's database transaction, so an interrupted
   * append means that deletion never committed and nothing is lost.
   */
  private async readAll(): Promise<DeletionLedgerRead> {
    let text: string;
    try {
      text = await readFile(this.path, 'utf8');
    } catch (error: unknown) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT')
        return { entries: [], unreadable: 0 };
      throw error;
    }
    const entries: DeletionLedgerEntry[] = [];
    let unreadable = 0;
    for (const line of text.split('\n')) {
      if (!line.trim()) continue;
      const entry = parseLine(line);
      if (entry) entries.push(entry);
      else unreadable += 1;
    }
    entries.sort((a, b) => a.deletedAt.getTime() - b.deletedAt.getTime());
    return { entries, unreadable };
  }

  private exclusive<T>(task: () => Promise<T>): Promise<T> {
    const run = this.tail.then(task, task);
    this.tail = run.catch(() => undefined);
    return run;
  }
}
