import * as Sentry from '@sentry/react-native';
import { env } from './env';

export type ErrorReportContext = {
  area: 'api' | 'app';
  operation: string;
  requestId?: string;
  route?: string;
  statusCode?: number;
};

type ScrubbableEvent = {
  message?: string;
  exception?: { values?: { type?: string; value?: string }[] };
  extra?: Record<string, unknown>;
  request?: object;
  user?: unknown;
  breadcrumbs?: unknown;
};

const REPORTED_MESSAGES = new Set(['API request failed', 'Application error']);
const ALLOWED_EXTRA = ['requestId', 'route', 'statusCode'] as const;
const IDENTIFIER = /^[A-Za-z_$][\w$]*$/u;

// Applies to every event, including errors the SDK captures automatically,
// whose messages may contain phone numbers, OTPs, tokens, or notes.
export const scrubEvent = <T extends ScrubbableEvent>(event: T): T => ({
  ...event,
  user: undefined,
  request: event.request
    ? {
        ...event.request,
        cookies: undefined,
        data: undefined,
        headers: undefined,
        query_string: undefined,
        url: undefined,
      }
    : undefined,
  breadcrumbs: undefined,
  message: event.message === undefined ? undefined : 'Redacted message',
  exception: event.exception
    ? {
        ...event.exception,
        values: event.exception.values?.map((value) => ({
          ...value,
          type:
            value.type && IDENTIFIER.test(value.type) ? value.type : 'Error',
          value:
            value.value && REPORTED_MESSAGES.has(value.value)
              ? value.value
              : 'Redacted error',
        })),
      }
    : undefined,
  extra: event.extra
    ? Object.fromEntries(
        ALLOWED_EXTRA.filter((key) => event.extra?.[key] !== undefined).map(
          (key) => [key, event.extra?.[key]],
        ),
      )
    : undefined,
});

let initialized = false;

export const initializeObservability = () => {
  if (initialized) return true;
  if (!env.EXPO_PUBLIC_SENTRY_DSN) return false;

  Sentry.init({
    dsn: env.EXPO_PUBLIC_SENTRY_DSN,
    environment: env.EXPO_PUBLIC_APP_ENV,
    sendDefaultPii: false,
    tracesSampleRate: env.EXPO_PUBLIC_SENTRY_TRACES_SAMPLE_RATE,
    beforeSend: (event) => scrubEvent(event),
  });
  initialized = true;
  return true;
};

export const reportError = (
  error: unknown,
  context: ErrorReportContext,
): string | undefined => {
  if (!initializeObservability()) return undefined;

  const safeError = new Error(
    context.area === 'api' ? 'API request failed' : 'Application error',
  );
  safeError.name = context.area === 'api' ? 'ApiError' : 'ApplicationError';
  if (error instanceof Error && error.stack) {
    safeError.stack = [
      `${safeError.name}: ${safeError.message}`,
      ...error.stack.split(/\r?\n/u).slice(1),
    ].join('\n');
  }

  return Sentry.captureException(safeError, {
    tags: {
      area: context.area,
      operation: context.operation,
    },
    extra: {
      requestId: context.requestId,
      route: context.route,
      statusCode: context.statusCode,
    },
  });
};

export const resetObservabilityForTests = () => {
  initialized = false;
};
