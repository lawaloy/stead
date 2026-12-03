import { EventEmitter } from 'node:events';
import { extractStatementPdf } from './statement-pdf';

jest.mock('node:worker_threads', () => {
  const { EventEmitter } =
    jest.requireActual<typeof import('node:events')>('node:events');
  class FakeWorker extends EventEmitter {
    static instances: FakeWorker[] = [];
    constructor() {
      super();
      FakeWorker.instances.push(this);
    }
    terminate = jest.fn(() => {
      this.emit('exit', 1);
      return Promise.resolve(1);
    });
  }
  return { Worker: FakeWorker };
});

import { Worker } from 'node:worker_threads';

type FakeWorker = EventEmitter & {
  terminate: jest.Mock;
};

const workers = () =>
  (Worker as unknown as { instances: FakeWorker[] }).instances;

describe('PDF worker settlement', () => {
  const bytes = Buffer.from('%PDF-test');
  const result = { csv: 'Date,Description,Debit,Credit' };

  beforeEach(() => {
    workers().length = 0;
  });

  it('resolves with the result when exit fires after a successful message', async () => {
    const pending = extractStatementPdf(bytes);
    const worker = workers()[0];
    worker.emit('message', result);
    worker.emit('exit', 0);
    await expect(pending).resolves.toEqual(result);
  });

  it('rejects with a customer-facing error when the worker exits before any message', async () => {
    const pending = extractStatementPdf(bytes);
    workers()[0].emit('exit', 1);
    await expect(pending).rejects.toThrow(
      'The PDF reader stopped before completing the statement.',
    );
  });
});
