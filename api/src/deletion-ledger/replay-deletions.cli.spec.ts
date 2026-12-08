import { AccountService } from '../account/account.service';
import { DELETION_LEDGER } from './deletion-ledger';
import { runReplayCli } from './replay-deletions.cli';

// The real module validates the full API environment when it is imported.
jest.mock('./replay-deletions.module', () => ({
  ReplayDeletionsModule: class {},
}));

describe('runReplayCli', () => {
  const deletedAt = new Date('2026-12-07T04:00:00.000Z');
  const context = (replayDeletion = jest.fn().mockResolvedValue(true)) => {
    const ledger = {
      readSince: jest.fn().mockResolvedValue({
        entries: [{ accountId: 'user-1', deletedAt }],
        unreadable: 0,
      }),
    };
    const app = {
      get: jest.fn((token: unknown) =>
        token === AccountService ? { replayDeletion } : ledger,
      ),
      close: jest.fn().mockResolvedValue(undefined),
    };
    return { app, ledger, replayDeletion };
  };

  it.each([[[]], [['--since', 'yesterday']]])(
    'requires a valid --since timestamp (%p)',
    async (args) => {
      const create = jest.fn();
      await expect(runReplayCli(args, create)).rejects.toThrow(
        'Pass --since <backup timestamp, ISO 8601>.',
      );
      expect(create).not.toHaveBeenCalled();
    },
  );

  it('replays ledger deletions since the backup and prints the counts', async () => {
    const { app, ledger, replayDeletion } = context();
    const write = jest.fn();
    await runReplayCli(
      ['--since', '2026-12-07T03:00:00Z'],
      () => Promise.resolve(app as never),
      write,
    );
    expect(app.get).toHaveBeenCalledWith(DELETION_LEDGER);
    expect(ledger.readSince).toHaveBeenCalled();
    expect(replayDeletion).toHaveBeenCalledWith('user-1');
    expect(write).toHaveBeenCalledWith(
      `${JSON.stringify({
        since: '2026-12-07T03:00:00.000Z',
        considered: 1,
        deleted: 1,
        alreadyGone: 0,
        unreadable: 0,
      })}\n`,
    );
    expect(app.close).toHaveBeenCalled();
  });

  it('closes the application context when a replay fails', async () => {
    const { app } = context(jest.fn().mockRejectedValue(new Error('db down')));
    await expect(
      runReplayCli(
        ['--since', '2026-12-07T03:00:00Z'],
        () => Promise.resolve(app as never),
        jest.fn(),
      ),
    ).rejects.toThrow('db down');
    expect(app.close).toHaveBeenCalled();
  });
});
