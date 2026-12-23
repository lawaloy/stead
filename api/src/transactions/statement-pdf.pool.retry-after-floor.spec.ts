import { StatementPdfBusyException, StatementPdfPool } from './statement-pdf';

jest.mock('node:worker_threads', () => {
  const { EventEmitter } =
    jest.requireActual<typeof import('node:events')>('node:events');
  class FakeWorker extends EventEmitter {
    unref = jest.fn();
    postMessage = jest.fn();
    terminate = jest.fn(() => Promise.resolve(1));
  }
  return { Worker: FakeWorker };
});

describe('StatementPdfPool Retry-After floor', () => {
  it('advertises at least one second when the queue wait is zero', async () => {
    const pool = new StatementPdfPool({
      concurrency: 1,
      queueLimit: 0,
      queueWaitMs: 0,
    });
    const inFlight = pool.extract(Buffer.from('%PDF-test'));
    inFlight.catch(() => undefined);
    const rejected = pool.extract(Buffer.from('%PDF-test'));

    await expect(rejected).rejects.toBeInstanceOf(StatementPdfBusyException);
    await expect(rejected).rejects.toMatchObject({ retryAfterSeconds: 1 });

    await pool.close();
  });
});
