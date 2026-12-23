import * as https from 'https';

export const DEFAULT_SMS_PROVIDER_TIMEOUT_MS = 10_000;

export type SmsProviderError = Error & { response?: unknown; code?: string };

export function smsProviderTimeoutMs(
  environment: NodeJS.ProcessEnv = process.env,
): number {
  const configured = Number(environment.SMS_PROVIDER_TIMEOUT_MS);
  return Number.isInteger(configured) && configured > 0
    ? configured
    : DEFAULT_SMS_PROVIDER_TIMEOUT_MS;
}

/**
 * Shared HTTPS transport for live SMS providers. The overall deadline covers
 * connect, upload, and a slow response, so a stalled provider fails the
 * attempt (and the queue retries it) instead of blocking the serial worker.
 */
export function postToSmsProvider(
  provider: 'Twilio' | 'Termii',
  options: https.RequestOptions,
  data: string,
  timeoutMs = smsProviderTimeoutMs(),
): Promise<unknown> {
  return new Promise<unknown>((resolve, reject) => {
    let deadline: NodeJS.Timeout | undefined;
    const settle = (finish: () => void) => {
      if (deadline) clearTimeout(deadline);
      deadline = undefined;
      finish();
    };

    const req = https.request(options, (res) => {
      let raw = '';
      res.on('data', (chunk) => (raw += chunk));
      res.on('end', () => {
        let parsed: unknown = raw;
        try {
          parsed = raw ? JSON.parse(raw) : {};
        } catch {
          // keep raw response
        }

        if (res.statusCode && res.statusCode >= 400) {
          const err: SmsProviderError = new Error(
            `${provider} API error ${res.statusCode}`,
          );
          err.response = parsed;
          return settle(() => reject(err));
        }

        settle(() => resolve(parsed));
      });
    });

    deadline = setTimeout(() => {
      const err: SmsProviderError = new Error(
        `${provider} API timed out after ${timeoutMs}ms`,
      );
      err.code = 'SMS_PROVIDER_TIMEOUT';
      settle(() => reject(err));
      req.destroy(err);
    }, timeoutMs);
    deadline.unref();

    req.on('error', (error) => settle(() => reject(error)));
    req.write(data);
    req.end();
  });
}
