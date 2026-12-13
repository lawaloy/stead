import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, mkdirSync } from 'node:fs';
import { mkdtemp, rename, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { runCommand } from './process-utils.mjs';

export const verifyArchive = async (file, expected, size) => {
  const hash = createHash('sha256');
  let bytes = 0;
  for await (const chunk of createReadStream(file)) {
    hash.update(chunk);
    bytes += chunk.length;
  }
  if (hash.digest('hex') !== expected || (size !== undefined && bytes !== size))
    throw new Error(
      `Archive checksum/size mismatch: ${file}. Nothing was installed.`,
    );
};

const retryableDownloadCodes = new Set([
  'ECONNRESET',
  'ETIMEDOUT',
  'EAI_AGAIN',
  'ERR_STREAM_PREMATURE_CLOSE',
  'UND_ERR_SOCKET',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT',
  'UND_ERR_RES_CONTENT_LENGTH_MISMATCH',
]);
const retryableStatuses = new Set([408, 429, 500, 502, 503, 504]);
const downloadAttempts = 3;

export const downloadArchive = async (url, file, { sha256 } = {}) => {
  const { origin, pathname } = new URL(url);
  const source = origin + pathname;
  const signal = AbortSignal.timeout(600_000);
  const temporary = await mkdtemp(join(dirname(file), '.stead-download-'));
  const partial = join(temporary, 'archive');
  try {
    for (let attempt = 1; attempt <= downloadAttempts; attempt++) {
      console.log(
        `Downloading ${source} (attempt ${attempt}/${downloadAttempts})`,
      );
      let status;
      let retryAfterMs = 0;
      try {
        const response = await fetch(url, { signal });
        if (!response.ok) {
          status = response.status;
          const after = response.headers?.get('retry-after');
          if (after)
            retryAfterMs = /^\d+$/.test(after)
              ? Number(after) * 1000
              : Date.parse(after) - Date.now() || 0;
          await response.body?.cancel();
          throw new Error(`HTTP ${status}`);
        }
        await pipeline(
          Readable.fromWeb(response.body),
          createWriteStream(partial),
          { signal },
        );
        if (sha256) await verifyArchive(partial, sha256);
        await rename(partial, file);
        return;
      } catch (error) {
        const code = error.cause?.code ?? error.code;
        const detail = code ? `${error.message} (${code})` : error.message;
        const message = `Archive download failed: ${detail} from ${source} on attempt ${attempt}/${downloadAttempts}.`;
        if (
          signal.aborted ||
          attempt === downloadAttempts ||
          !(retryableStatuses.has(status) || retryableDownloadCodes.has(code))
        ) {
          throw new Error(message, { cause: error });
        }
        const waitMs = Math.max(1000 * 2 ** (attempt - 1), retryAfterMs);
        if (waitMs > 30_000) throw new Error(message, { cause: error });
        console.warn(`${message} Retrying in ${waitMs} ms.`);
        await delay(waitMs, undefined, { signal });
      }
    }
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
};

export const extractZip = async (archive, destination) => {
  if (process.platform === 'win32') {
    mkdirSync(destination, { recursive: true });
    await runCommand('tar.exe', ['-xf', archive, '-C', destination]);
  } else await runCommand('unzip', ['-q', archive, '-d', destination]);
};

// Windows scanners can briefly retain handles after tar exits. Retry only
// those filesystem locks; checksum, permission and SDK failures still fail.
export const moveExtractedPackage = async (
  source,
  destination,
  move = rename,
  pause = delay,
) => {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await move(source, destination);
    } catch (error) {
      if (!['EPERM', 'EBUSY'].includes(error.code) || attempt >= 10)
        throw error;
      await pause(Math.min(200 * (attempt + 1), 1000));
    }
  }
};
