import { randomUUID } from 'node:crypto';

export const ERROR_REPORTER = Symbol('ERROR_REPORTER');
const SEND_TIMEOUT_MS = 2_000;
const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;
const STACK_FRAME = /^\s*at (?:(.+?) \()?(.+?):(\d+):(\d+)\)?$/;

export type ErrorReportContext = {
  operation: string;
  /** Scheduler, poll, and job failures outside an HTTP request. */
  background?: true;
  requestId?: string;
  route?: string;
  statusCode?: number;
  /** Bounded notification job type, never a job or user identifier. */
  jobType?: string;
  terminal?: boolean;
  /** Bounded provider name (`twilio`, `termii`), never a phone or code. */
  provider?: string;
  /**
   * A non-error condition worth tracking: reported at warning level with a
   * fixed message for the condition.
   */
  condition?: 'sms_delivery_unconfirmed';
};

const CONDITION_MESSAGES: Record<
  NonNullable<ErrorReportContext['condition']>,
  string
> = {
  sms_delivery_unconfirmed: 'SMS provider accepted without a message ID',
};

type SentryTarget = { url: string; auth: string; dsn: string };
type SendEnvelope = (
  url: string,
  init: {
    method: 'POST';
    headers: Record<string, string>;
    body: string;
    signal: AbortSignal;
  },
) => Promise<unknown>;

export function parseSentryDsn(dsn: string): SentryTarget {
  const parsed = new URL(dsn);
  const projectId = parsed.pathname.split('/').filter(Boolean).pop();
  if (!parsed.username || !projectId) {
    throw new Error('SENTRY_DSN must include a public key and project ID');
  }
  const prefix = parsed.pathname.slice(0, parsed.pathname.lastIndexOf('/'));
  return {
    url: `${parsed.protocol}//${parsed.host}${prefix}/api/${projectId}/envelope/`,
    auth: `Sentry sentry_version=7, sentry_client=stead-api/1.0, sentry_key=${parsed.username}`,
    dsn,
  };
}

const stackFrames = (error: unknown) => {
  if (!(error instanceof Error) || !error.stack) return undefined;
  const frames = error.stack
    .split(/\r?\n/u)
    .slice(1)
    .map((line) => STACK_FRAME.exec(line))
    .filter((match): match is RegExpExecArray => match !== null)
    .map(([, fn, filename, lineno, colno]) => ({
      function: fn ?? '?',
      filename,
      lineno: Number(lineno),
      colno: Number(colno),
      in_app: !filename.includes('node_modules'),
    }))
    .reverse();
  return frames.length ? { frames } : undefined;
};

/**
 * Optional server error reporting to a Sentry-compatible endpoint. Disabled,
 * with no network activity, when SENTRY_DSN is empty. Events carry a fixed
 * message, the error class name, stack frames, and allowlisted context only,
 * never request data, error messages, users, or identifiers.
 */
export class ErrorReporter {
  private readonly target: SentryTarget | null;

  constructor(
    private readonly environment: NodeJS.ProcessEnv = process.env,
    private readonly send: SendEnvelope = (url, init) => fetch(url, init),
  ) {
    const dsn = environment.SENTRY_DSN?.trim();
    this.target = dsn ? parseSentryDsn(dsn) : null;
  }

  get enabled(): boolean {
    return this.target !== null;
  }

  buildEvent(error: unknown, context: ErrorReportContext) {
    const name = error instanceof Error ? error.name : '';
    return {
      event_id: randomUUID().replace(/-/g, ''),
      timestamp: Date.now() / 1_000,
      platform: 'node',
      level: context.condition ? 'warning' : 'error',
      logger: 'stead-api',
      environment:
        this.environment.SENTRY_ENVIRONMENT?.trim() ||
        this.environment.NODE_ENV ||
        'development',
      release: this.environment.SENTRY_RELEASE?.trim() || undefined,
      tags: { operation: context.operation },
      extra: {
        requestId: context.requestId,
        route: context.route,
        statusCode: context.statusCode,
        jobType: context.jobType,
        terminal: context.terminal,
        provider: context.provider,
      },
      exception: {
        values: [
          {
            type: IDENTIFIER.test(name) ? name : 'Error',
            value: context.condition
              ? CONDITION_MESSAGES[context.condition]
              : context.background
                ? 'Background task failed'
                : 'Unhandled API error',
            stacktrace: stackFrames(error),
          },
        ],
      },
    };
  }

  /** Fire-and-forget; reporting failures never affect the caller. */
  capture(error: unknown, context: ErrorReportContext): Promise<void> {
    if (!this.target) return Promise.resolve();
    const event = this.buildEvent(error, context);
    const envelope = [
      JSON.stringify({
        event_id: event.event_id,
        sent_at: new Date().toISOString(),
        dsn: this.target.dsn,
      }),
      JSON.stringify({ type: 'event' }),
      JSON.stringify(event),
    ].join('\n');
    return this.send(this.target.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-sentry-envelope',
        'X-Sentry-Auth': this.target.auth,
      },
      body: envelope,
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    }).then(
      () => undefined,
      () => undefined,
    );
  }
}
