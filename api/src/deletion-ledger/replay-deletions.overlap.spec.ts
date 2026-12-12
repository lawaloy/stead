import { replayDeletions } from './replay-deletions';

describe('replayDeletions backup overlap window', () => {
  it('reads the ledger from one hour before the backup timestamp', async () => {
    // Distinct from the duplicate-account and invalid-date cases, which
    // subtract the exported constant. A restore can miss an in-flight
    // deletion if this lookback shrinks to zero.
    const ledger = {
      readSince: jest.fn().mockResolvedValue({ entries: [], unreadable: 0 }),
    };

    await replayDeletions({
      since: new Date('2026-12-07T10:00:00.000Z'),
      ledger: ledger as never,
      replayDeletion: jest.fn(),
    });

    expect(ledger.readSince).toHaveBeenCalledTimes(1);
    expect(ledger.readSince).toHaveBeenCalledWith(
      new Date('2026-12-07T09:00:00.000Z'),
    );
  });
});
