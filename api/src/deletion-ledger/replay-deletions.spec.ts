import { REPLAY_OVERLAP_MS, replayDeletions } from './replay-deletions';

describe('replayDeletions', () => {
  const since = new Date('2026-12-07T10:00:00.000Z');

  it('replays each account once, from slightly before the backup', async () => {
    const ledger = {
      readSince: jest.fn().mockResolvedValue({
        entries: [
          { accountId: 'user_a', deletedAt: new Date() },
          { accountId: 'user_b', deletedAt: new Date() },
          { accountId: 'user_a', deletedAt: new Date() },
        ],
        unreadable: 1,
      }),
    };
    const replayDeletion = jest
      .fn()
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);

    await expect(
      replayDeletions({ since, ledger: ledger as never, replayDeletion }),
    ).resolves.toEqual({
      considered: 2,
      deleted: 1,
      alreadyGone: 1,
      unreadable: 1,
    });
    expect(ledger.readSince).toHaveBeenCalledWith(
      new Date(since.getTime() - REPLAY_OVERLAP_MS),
    );
    expect(replayDeletion.mock.calls).toEqual([['user_a'], ['user_b']]);
  });

  it('rejects an invalid backup timestamp before reading the ledger', async () => {
    const ledger = { readSince: jest.fn() };
    await expect(
      replayDeletions({
        since: new Date('not a date'),
        ledger: ledger as never,
        replayDeletion: jest.fn(),
      }),
    ).rejects.toThrow('The backup timestamp is not a valid date.');
    expect(ledger.readSince).not.toHaveBeenCalled();
  });

  it('stops on a deletion error so the operator can rerun', async () => {
    const ledger = {
      readSince: jest.fn().mockResolvedValue({
        entries: [{ accountId: 'user_a', deletedAt: new Date() }],
        unreadable: 0,
      }),
    };
    await expect(
      replayDeletions({
        since,
        ledger: ledger as never,
        replayDeletion: jest.fn().mockRejectedValue(new Error('db down')),
      }),
    ).rejects.toThrow('db down');
  });
});
