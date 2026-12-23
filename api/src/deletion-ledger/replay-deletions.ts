import type { DeletionLedger } from './deletion-ledger';

/**
 * Entries this much older than the backup timestamp are replayed too. A
 * deletion records its time just before its transaction commits, so one in
 * flight while the backup ran can carry a time slightly before the backup
 * yet be missing from it. Replaying a deletion the backup already reflects
 * is a no-op, so the overlap is safe.
 */
export const REPLAY_OVERLAP_MS = 60 * 60 * 1000;

export type ReplayDeletionsResult = {
  /** Distinct accounts in the ledger window. */
  considered: number;
  /** Accounts the restore brought back and the replay deleted again. */
  deleted: number;
  /** Accounts not in the restored database: nothing to do. */
  alreadyGone: number;
  /** Ledger lines that could not be parsed (interrupted writes). */
  unreadable: number;
};

export async function replayDeletions(input: {
  since: Date;
  ledger: DeletionLedger;
  /** The account service's replay path; false when already gone. */
  replayDeletion: (accountId: string) => Promise<boolean>;
}): Promise<ReplayDeletionsResult> {
  if (Number.isNaN(input.since.getTime()))
    throw new Error('The backup timestamp is not a valid date.');
  const { entries, unreadable } = await input.ledger.readSince(
    new Date(input.since.getTime() - REPLAY_OVERLAP_MS),
  );
  const accountIds = [...new Set(entries.map((entry) => entry.accountId))];
  let deleted = 0;
  for (const accountId of accountIds) {
    if (await input.replayDeletion(accountId)) deleted += 1;
  }
  return {
    considered: accountIds.length,
    deleted,
    alreadyGone: accountIds.length - deleted,
    unreadable,
  };
}
