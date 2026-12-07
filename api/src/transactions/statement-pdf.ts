import {
  BadRequestException,
  type OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import type { ExtractedStatement } from '../contracts/generated/types.gen';

export const MAX_STATEMENT_PDF_BYTES = 4 * 1024 * 1024;
const EXTRACTION_TIMEOUT_MS = 15_000;
// Replace a reader after this many statements so pdf.js state in one worker
// cannot grow without bound. The replacement costs one cold start (~0.2 s).
export const STATEMENT_PDF_JOBS_PER_READER = 200;

export type StatementPdfPoolOptions = {
  /** Readers (worker threads) extracting at the same time. */
  concurrency: number;
  /** Uploads allowed to wait for a free reader. */
  queueLimit: number;
  /** Longest wait for a free reader before answering 503. */
  queueWaitMs: number;
};

/** Leaves one core for the event loop that serves every other endpoint. */
export const defaultStatementPdfConcurrency = () =>
  Math.max(1, availableParallelism() - 1);

export class StatementPdfBusyException extends ServiceUnavailableException {
  constructor(readonly retryAfterSeconds: number) {
    super('Statement processing is busy. Please try again shortly.');
  }
}

type Job = {
  bytes: Buffer;
  resolve: (result: ExtractedStatement) => void;
  reject: (error: Error) => void;
  waitTimer?: NodeJS.Timeout;
};
type Reader = {
  worker: Worker;
  jobs: number;
  settle?: (outcome: (job: Job) => void, reusable: boolean) => void;
};

/**
 * Long-lived worker threads that read PDF statements off the event loop.
 *
 * Each upload used to start a fresh worker, and that worker's cold start
 * (thread, module load, and pdf.js warm-up) took about 190 ms of a ~196 ms
 * extraction, while a warm reader parses the same statement in about 6 ms.
 * With a hardcoded limit of two such workers, throughput capped near 8-10
 * statements per second. Readers now stay alive between uploads, their count
 * is configurable, and uploads that find every reader busy wait briefly in a
 * bounded queue before a 503 with Retry-After.
 */
export class StatementPdfPool implements OnModuleDestroy {
  private readonly idle: Reader[] = [];
  private readonly queue: Job[] = [];
  private active = 0;
  private closed = false;

  constructor(private readonly options: StatementPdfPoolOptions) {}

  async extract(bytes?: Buffer): Promise<ExtractedStatement> {
    if (!bytes || bytes.subarray(0, 5).toString('ascii') !== '%PDF-')
      throw new BadRequestException('Choose a valid PDF statement.');
    return new Promise<ExtractedStatement>((resolve, reject) => {
      const job: Job = { bytes, resolve, reject };
      if (this.closed) return reject(this.busy());
      if (this.active < this.options.concurrency) return this.run(job);
      if (this.queue.length >= this.options.queueLimit)
        return reject(this.busy());
      job.waitTimer = setTimeout(() => {
        this.queue.splice(this.queue.indexOf(job), 1);
        reject(this.busy());
      }, this.options.queueWaitMs);
      job.waitTimer.unref();
      this.queue.push(job);
    });
  }

  async close() {
    this.closed = true;
    for (const job of this.queue.splice(0)) {
      clearTimeout(job.waitTimer);
      job.reject(this.busy());
    }
    await Promise.all(this.idle.splice(0).map((reader) => this.retire(reader)));
  }

  onModuleDestroy() {
    return this.close();
  }

  private busy() {
    return new StatementPdfBusyException(
      Math.max(1, Math.ceil(this.options.queueWaitMs / 1_000)),
    );
  }

  private run(job: Job) {
    this.active++;
    const reader = this.idle.pop() ?? this.spawn();
    reader.jobs++;
    const timer = setTimeout(
      () =>
        reader.settle?.(
          (current) =>
            current.reject(
              new BadRequestException(
                'This PDF took too long to read. Export a shorter date range.',
              ),
            ),
          false,
        ),
      EXTRACTION_TIMEOUT_MS,
    );
    // Timers never hold the process open; an in-flight request already does.
    timer.unref();
    reader.settle = (outcome, reusable) => {
      reader.settle = undefined;
      clearTimeout(timer);
      outcome(job);
      this.active--;
      if (
        reusable &&
        !this.closed &&
        reader.jobs < STATEMENT_PDF_JOBS_PER_READER
      )
        this.idle.push(reader);
      else void this.retire(reader);
      this.next();
    };
    reader.worker.postMessage(job.bytes);
  }

  private next() {
    while (this.active < this.options.concurrency && this.queue.length) {
      const job = this.queue.shift()!;
      clearTimeout(job.waitTimer);
      this.run(job);
    }
  }

  private spawn(): Reader {
    // Node can execute the source worker directly during tests. Production
    // uses the compiled module alongside this file in dist.
    const module = __filename.endsWith('.ts')
      ? 'statement-pdf.worker.mts'
      : 'statement-pdf.worker.mjs';
    const worker = new Worker(join(__dirname, module), {
      resourceLimits: { maxOldGenerationSizeMb: 96 },
      stdout: true,
      stderr: true,
      execArgv: [],
    });
    // An idle reader must not keep the process alive on shutdown.
    worker.unref();
    const reader: Reader = { worker, jobs: 0 };
    worker.on('message', (result: ExtractedStatement | { error: string }) =>
      reader.settle?.(
        (job) =>
          'error' in result
            ? job.reject(new BadRequestException(result.error))
            : job.resolve(result),
        true,
      ),
    );
    worker.on('error', () =>
      reader.settle?.(
        (job) =>
          job.reject(
            new BadRequestException(
              'Unable to process this PDF. Try a smaller statement.',
            ),
          ),
        false,
      ),
    );
    worker.on('exit', () => {
      const index = this.idle.indexOf(reader);
      if (index >= 0) this.idle.splice(index, 1);
      reader.settle?.(
        (job) =>
          job.reject(
            new BadRequestException(
              'The PDF reader stopped before completing the statement.',
            ),
          ),
        false,
      );
    });
    return reader;
  }

  private async retire(reader: Reader) {
    reader.worker.removeAllListeners();
    try {
      await reader.worker.terminate();
    } catch {
      // Already stopped.
    }
  }
}

export const statementPdfPoolProvider = {
  provide: StatementPdfPool,
  inject: [ConfigService],
  useFactory: (config: ConfigService) => {
    const concurrency =
      config.get<number>('STATEMENT_PDF_CONCURRENCY') ??
      defaultStatementPdfConcurrency();
    return new StatementPdfPool({
      concurrency,
      queueLimit:
        config.get<number>('STATEMENT_PDF_QUEUE_LIMIT') ?? concurrency * 4,
      queueWaitMs: config.get<number>('STATEMENT_PDF_QUEUE_WAIT_MS') ?? 2_000,
    });
  },
};
