import { BadRequestException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { EventEmitter } from 'node:events';
import {
  STATEMENT_PDF_JOBS_PER_READER,
  StatementPdfBusyException,
  StatementPdfPool,
  defaultStatementPdfConcurrency,
  statementPdfPoolProvider,
} from './statement-pdf';

jest.mock('node:worker_threads', () => {
  const { EventEmitter } =
    jest.requireActual<typeof import('node:events')>('node:events');
  class FakeWorker extends EventEmitter {
    static instances: FakeWorker[] = [];
    posted: unknown[] = [];
    constructor() {
      super();
      FakeWorker.instances.push(this);
    }
    unref = jest.fn();
    postMessage = jest.fn((message: unknown) => this.posted.push(message));
    terminate = jest.fn(() => {
      this.emit('exit', 1);
      return Promise.resolve(1);
    });
  }
  return { Worker: FakeWorker };
});

import { Worker } from 'node:worker_threads';

type FakeWorker = EventEmitter & {
  posted: unknown[];
  unref: jest.Mock;
  postMessage: jest.Mock;
  terminate: jest.Mock;
};

const workers = () =>
  (Worker as unknown as { instances: FakeWorker[] }).instances;
const bytes = Buffer.from('%PDF-test');
const result = { csv: 'Date,Description,Debit,Credit' };
const flush = () => new Promise((resolve) => setImmediate(resolve));
// Uploads left pending or rejected at shutdown must not fail the run.
const background = (pending: Promise<unknown>) => {
  pending.catch(() => undefined);
};

describe('StatementPdfPool', () => {
  let pool: StatementPdfPool;
  const coldPool = (
    options: Partial<ConstructorParameters<typeof StatementPdfPool>[0]> = {},
  ) =>
    (pool = new StatementPdfPool({
      concurrency: 1,
      queueLimit: 1,
      queueWaitMs: 1_000,
      ...options,
    }));
  const create = (
    options?: Partial<ConstructorParameters<typeof StatementPdfPool>[0]>,
  ) => {
    coldPool(options);
    pool.onModuleInit();
    workers()[0].emit('message', 'ready');
  };

  beforeEach(() => {
    workers().length = 0;
  });
  afterEach(async () => {
    jest.useRealTimers();
    await pool?.close();
  });

  it('rejects anything that is not a PDF before using a reader', async () => {
    coldPool();
    await expect(pool.extract(undefined)).rejects.toThrow(
      'Choose a valid PDF statement.',
    );
    await expect(pool.extract(Buffer.from('hello'))).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(workers()).toHaveLength(0);
  });

  it('keeps one reader alive across statements instead of starting one per upload', async () => {
    create();
    const first = pool.extract(bytes);
    const [worker] = workers();
    expect(worker.unref).toHaveBeenCalled();
    expect(worker.posted).toEqual([bytes]);
    worker.emit('message', result);
    await expect(first).resolves.toEqual(result);

    const second = pool.extract(bytes);
    worker.emit('message', result);
    await expect(second).resolves.toEqual(result);
    expect(workers()).toHaveLength(1);
    expect(worker.terminate).not.toHaveBeenCalled();
  });

  it('keeps the reader after a customer-facing extraction error', async () => {
    create();
    const pending = pool.extract(bytes);
    workers()[0].emit('message', {
      error: 'Choose a PDF with at most 20 pages.',
    });
    await expect(pending).rejects.toThrow(
      'Choose a PDF with at most 20 pages.',
    );
    const next = pool.extract(bytes);
    workers()[0].emit('message', result);
    await expect(next).resolves.toEqual(result);
    expect(workers()).toHaveLength(1);
  });

  it('runs up to the configured concurrency at once', () => {
    create({ concurrency: 3, queueLimit: 0 });
    background(pool.extract(bytes));
    background(pool.extract(bytes));
    background(pool.extract(bytes));
    expect(workers()).toHaveLength(3);
  });

  it('queues an upload until a reader is free', async () => {
    create();
    const first = pool.extract(bytes);
    const queued = pool.extract(bytes);
    const [worker] = workers();
    expect(worker.posted).toHaveLength(1);
    worker.emit('message', result);
    await first;
    expect(worker.posted).toHaveLength(2);
    worker.emit('message', { csv: 'second' });
    await expect(queued).resolves.toEqual({ csv: 'second' });
  });

  it('answers busy with a retry hint when the queue is full', async () => {
    create({ queueWaitMs: 2_500 });
    background(pool.extract(bytes));
    background(pool.extract(bytes));
    const rejected = pool.extract(bytes);
    await expect(rejected).rejects.toBeInstanceOf(StatementPdfBusyException);
    await expect(rejected).rejects.toMatchObject({
      retryAfterSeconds: 3,
      message: 'Statement processing is busy. Please try again shortly.',
    });
  });

  it('answers busy when no reader frees up within the queue wait', async () => {
    jest.useFakeTimers();
    create({ queueWaitMs: 500 });
    const first = pool.extract(bytes);
    const queued = pool.extract(bytes);
    jest.advanceTimersByTime(500);
    await expect(queued).rejects.toMatchObject({ retryAfterSeconds: 1 });
    workers()[0].emit('message', result);
    await expect(first).resolves.toEqual(result);
    expect(workers()[0].posted).toHaveLength(1);
  });

  it('returns busy during startup and gives a retried upload its own extraction budget', async () => {
    jest.useFakeTimers();
    coldPool({ queueWaitMs: 2_000 });
    pool.onModuleInit();
    const first = pool.extract(bytes);
    jest.advanceTimersByTime(16_000);
    await expect(first).rejects.toMatchObject({ retryAfterSeconds: 2 });
    expect(workers()[0].posted).toEqual([]);

    const retry = pool.extract(bytes);
    const [worker] = workers();
    worker.emit('message', 'ready');
    expect(workers()).toHaveLength(1);
    expect(worker.posted).toEqual([bytes]);
    jest.advanceTimersByTime(14_999);
    worker.emit('message', result);
    await expect(retry).resolves.toEqual(result);
  });

  it('retires a stalled startup and lets another reader serve the next request', async () => {
    jest.useFakeTimers();
    coldPool();
    pool.onModuleInit();
    jest.advanceTimersByTime(30_000);
    expect(workers()[0].terminate).toHaveBeenCalled();
    const next = pool.extract(bytes);
    expect(workers()).toHaveLength(2);
    workers()[1].emit('message', 'ready');
    workers()[1].emit('message', result);
    await expect(next).resolves.toEqual(result);
  });

  it('reports a worker bootstrap error as temporary unavailability', async () => {
    coldPool();
    const pending = pool.extract(bytes);
    workers()[0].emit('error', new Error('unable to load reader'));
    await expect(pending).rejects.toBeInstanceOf(StatementPdfBusyException);
    expect(workers()[0].posted).toHaveLength(0);
  });

  it('times out a slow statement and replaces its reader', async () => {
    jest.useFakeTimers();
    create();
    const slow = pool.extract(bytes);
    jest.advanceTimersByTime(15_000);
    await expect(slow).rejects.toThrow(
      'This PDF took too long to read. Export a shorter date range.',
    );
    expect(workers()[0].terminate).toHaveBeenCalled();
    background(pool.extract(bytes));
    expect(workers()).toHaveLength(2);
  });

  it('replaces a reader that fails', async () => {
    create();
    const pending = pool.extract(bytes);
    workers()[0].emit('error', new Error('ERR_WORKER_OUT_OF_MEMORY'));
    await expect(pending).rejects.toThrow(
      'Unable to process this PDF. Try a smaller statement.',
    );
    expect(workers()[0].terminate).toHaveBeenCalled();
    background(pool.extract(bytes));
    expect(workers()).toHaveLength(2);
  });

  it('rejects with a customer-facing error when the reader exits before any message', async () => {
    create();
    const pending = pool.extract(bytes);
    workers()[0].emit('exit', 1);
    await expect(pending).rejects.toThrow(
      'The PDF reader stopped before completing the statement.',
    );
    background(pool.extract(bytes));
    expect(workers()).toHaveLength(2);
  });

  it('forgets an idle reader that exits on its own', async () => {
    create();
    const pending = pool.extract(bytes);
    workers()[0].emit('message', result);
    await pending;
    workers()[0].emit('exit', 1);
    background(pool.extract(bytes));
    expect(workers()).toHaveLength(2);
  });

  it('recycles a reader after its statement budget', async () => {
    create();
    for (let job = 0; job < STATEMENT_PDF_JOBS_PER_READER; job++) {
      const pending = pool.extract(bytes);
      workers()[0].emit('message', result);
      await pending;
    }
    expect(workers()[0].terminate).toHaveBeenCalled();
    background(pool.extract(bytes));
    expect(workers()).toHaveLength(2);
  });

  it('settles a result that arrives after its reader was released', async () => {
    create();
    const pending = pool.extract(bytes);
    const [worker] = workers();
    worker.emit('message', result);
    worker.emit('exit', 0);
    await expect(pending).resolves.toEqual(result);
  });

  it('rejects queued uploads and stops idle readers on shutdown', async () => {
    create();
    const first = pool.extract(bytes);
    workers()[0].emit('message', result);
    await first;
    const busy = pool.extract(bytes);
    const queued = pool.extract(bytes);
    await pool.onModuleDestroy();
    await expect(queued).rejects.toBeInstanceOf(StatementPdfBusyException);
    await expect(pool.extract(bytes)).rejects.toBeInstanceOf(
      StatementPdfBusyException,
    );
    workers()[0].emit('message', result);
    await expect(busy).resolves.toEqual(result);
    await flush();
    expect(workers()[0].terminate).toHaveBeenCalled();
  });

  it('ignores a reader that is already gone when stopping it', async () => {
    create();
    const first = pool.extract(bytes);
    workers()[0].emit('message', result);
    await first;
    workers()[0].terminate.mockRejectedValueOnce(new Error('gone'));
    await expect(pool.close()).resolves.toBeUndefined();
  });
});

describe('statementPdfPoolProvider', () => {
  const build = (values: Record<string, number | undefined>) =>
    statementPdfPoolProvider.useFactory({
      get: (key: string) => values[key],
    } as unknown as ConfigService) as unknown as {
      options: { concurrency: number; queueLimit: number; queueWaitMs: number };
    };

  it('defaults to one reader per spare core, four queued uploads each, and a 2 s wait', () => {
    expect(build({}).options).toEqual({
      concurrency: defaultStatementPdfConcurrency(),
      queueLimit: defaultStatementPdfConcurrency() * 4,
      queueWaitMs: 2_000,
    });
    expect(defaultStatementPdfConcurrency()).toBeGreaterThanOrEqual(1);
  });

  it('uses the configured limits', () => {
    expect(
      build({
        STATEMENT_PDF_CONCURRENCY: 6,
        STATEMENT_PDF_QUEUE_LIMIT: 0,
        STATEMENT_PDF_QUEUE_WAIT_MS: 750,
      }).options,
    ).toEqual({ concurrency: 6, queueLimit: 0, queueWaitMs: 750 });
  });
});
