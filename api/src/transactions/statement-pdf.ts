import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import type { ExtractedStatement } from '../contracts/generated/types.gen';

export const MAX_STATEMENT_PDF_BYTES = 4 * 1024 * 1024;
let activeReaders = 0;

export async function extractStatementPdf(
  bytes?: Buffer,
): Promise<ExtractedStatement> {
  if (!bytes || bytes.subarray(0, 5).toString('ascii') !== '%PDF-')
    throw new BadRequestException('Choose a valid PDF statement.');
  if (activeReaders >= 2)
    throw new ServiceUnavailableException(
      'Statement processing is busy. Please try again shortly.',
    );
  // Node can execute the source worker directly during tests. Production uses
  // the compiled module alongside this file in dist.
  const module = __filename.endsWith('.ts')
    ? 'statement-pdf.worker.mts'
    : 'statement-pdf.worker.mjs';
  const worker = new Worker(join(__dirname, module), {
    workerData: bytes,
    resourceLimits: { maxOldGenerationSizeMb: 96 },
    stdout: true,
    stderr: true,
    execArgv: [],
  });
  activeReaders++;
  const timeout = AbortSignal.timeout(15_000);
  try {
    return await new Promise<ExtractedStatement>((resolve, reject) => {
      timeout.addEventListener(
        'abort',
        () =>
          reject(
            new BadRequestException(
              'This PDF took too long to read. Export a shorter date range.',
            ),
          ),
        { once: true },
      );
      worker.once(
        'message',
        (result: ExtractedStatement | { error: string }) =>
          'error' in result
            ? reject(new BadRequestException(result.error))
            : resolve(result),
      );
      worker.once('error', () =>
        reject(
          new BadRequestException(
            'Unable to process this PDF. Try a smaller statement.',
          ),
        ),
      );
      worker.once('exit', () =>
        reject(
          new BadRequestException(
            'The PDF reader stopped before completing the statement.',
          ),
        ),
      );
    });
  } finally {
    try {
      await worker.terminate();
    } finally {
      activeReaders--;
    }
  }
}
