import * as Joi from 'joi';
import { isAbsolute } from 'node:path';

type EnvInput = {
  NODE_ENV?: string;
  JWT_SECRET?: string;
  SMS_PROVIDER?: string;
  DEV_EXPOSE_OTP?: string;
  AUTH_INSPECTION_OPERATOR_USER_IDS?: string;
  AUTH_DEVICE_IDENTIFIER_SECRET?: string;
  NOTIFICATION_PAYLOAD_ENCRYPTION_KEY?: string;
  AUTH_OTP_VERIFICATION_ENCRYPTION_KEY?: string;
  LOG_FORMAT?: string;
  LOG_LEVEL?: string;
  AUTH_OTP_REQUEST_LIMIT_PER_HOUR?: number;
  AUTH_OTP_REQUEST_LIMIT_PER_IP_PER_HOUR?: number;
  AUTH_OTP_REQUEST_LIMIT_PER_DEVICE_PER_HOUR?: number;
  AUTH_OTP_RESEND_COOLDOWN_MS?: number;
  AUTH_OTP_MAX_VERIFY_ATTEMPTS?: number;
  AUTH_OTP_VERIFY_FAILURE_LIMIT_PER_IP_WINDOW?: number;
  AUTH_OTP_VERIFY_FAILURE_LIMIT_PER_DEVICE_WINDOW?: number;
  AUTH_OTP_VERIFY_FAILURE_WINDOW_MS?: number;
  TWILIO_ACCOUNT_SID?: string;
  TWILIO_AUTH_TOKEN?: string;
  TWILIO_FROM?: string;
  TWILIO_MESSAGING_SERVICE_SID?: string;
  TERMII_API_KEY?: string;
  TERMII_SENDER_ID?: string;
  DELETION_LEDGER_PATH?: string;
};

export const envSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'test', 'production')
    .default('development'),
  PORT: Joi.number().port().default(3000),
  DATABASE_URL: Joi.string().uri().required(),
  JWT_SECRET: Joi.string().min(16).required(),
  JWT_EXPIRES_IN: Joi.string().default('15m'),
  AUTH_REFRESH_TOKEN_EXPIRES_IN: Joi.string().default('30d'),
  AUTH_REFRESH_FAMILY_MAX_AGE: Joi.string().default('90d'),
  AUTH_REFRESH_MAX_FAMILIES_PER_USER: Joi.number().integer().min(1).default(5),
  AUTH_INSPECTION_OPERATOR_USER_IDS: Joi.string().allow('').default(''),
  AUTH_DEVICE_IDENTIFIER_SECRET: Joi.string().min(32).required(),
  NOTIFICATION_PAYLOAD_ENCRYPTION_KEY: Joi.string().min(32).required(),
  AUTH_OTP_VERIFICATION_ENCRYPTION_KEY: Joi.string().min(32).required(),
  LOG_FORMAT: Joi.string().valid('json', 'text').default('json'),
  LOG_LEVEL: Joi.string()
    .valid('debug', 'info', 'warn', 'error')
    .default('info'),
  SENTRY_DSN: Joi.string()
    .uri({ scheme: ['https', 'http'] })
    .allow('')
    .optional(),
  SENTRY_ENVIRONMENT: Joi.string().allow('').optional(),
  SENTRY_RELEASE: Joi.string().allow('').optional(),
  AUTH_OTP_REQUEST_LIMIT_PER_HOUR: Joi.number().integer().min(1).default(5),
  AUTH_OTP_REQUEST_LIMIT_PER_IP_PER_HOUR: Joi.number()
    .integer()
    .min(1)
    .default(20),
  AUTH_OTP_REQUEST_LIMIT_PER_DEVICE_PER_HOUR: Joi.number()
    .integer()
    .min(1)
    .default(5),
  AUTH_OTP_RESEND_COOLDOWN_MS: Joi.number()
    .integer()
    .min(1_000)
    .default(60_000),
  AUTH_OTP_MAX_VERIFY_ATTEMPTS: Joi.number().integer().min(1).default(5),
  AUTH_OTP_VERIFY_FAILURE_LIMIT_PER_IP_WINDOW: Joi.number()
    .integer()
    .min(1)
    .default(10),
  AUTH_OTP_VERIFY_FAILURE_LIMIT_PER_DEVICE_WINDOW: Joi.number()
    .integer()
    .min(1)
    .default(8),
  AUTH_OTP_VERIFY_FAILURE_WINDOW_MS: Joi.number()
    .integer()
    .min(1_000)
    .default(15 * 60 * 1000),
  DATA_RETENTION_DAYS: Joi.number().integer().min(1).max(3650).default(30),
  DELETION_LEDGER_PATH: Joi.string().default('var/deletion-ledger.jsonl'),
  // Unset concurrency defaults to os.availableParallelism() - 1 (at least 1),
  // and an unset queue limit to four uploads per reader.
  STATEMENT_PDF_CONCURRENCY: Joi.number().integer().min(1).max(64).optional(),
  STATEMENT_PDF_QUEUE_LIMIT: Joi.number()
    .integer()
    .min(0)
    .max(1_000)
    .optional(),
  STATEMENT_PDF_QUEUE_WAIT_MS: Joi.number()
    .integer()
    .min(0)
    .max(10_000)
    .default(2_000),
  API_THROTTLE_TTL_MS: Joi.number()
    .integer()
    .min(1_000)
    .max(3_600_000)
    .default(60_000),
  API_THROTTLE_LIMIT: Joi.number().integer().min(1).max(1_000_000).default(120),
  SMS_PROVIDER: Joi.string().valid('twilio', 'termii', 'dev').default('twilio'),
  DEV_EXPOSE_OTP: Joi.string().valid('true', 'false').default('false'),
  SMS_PROVIDER_TIMEOUT_MS: Joi.number()
    .integer()
    .min(1_000)
    .max(60_000)
    .default(10_000),
  TWILIO_ACCOUNT_SID: Joi.string().allow('').optional(),
  TWILIO_AUTH_TOKEN: Joi.string().allow('').optional(),
  TWILIO_FROM: Joi.string().allow('').optional(),
  TWILIO_MESSAGING_SERVICE_SID: Joi.string().allow('').optional(),
  TERMII_API_KEY: Joi.string().allow('').optional(),
  TERMII_SENDER_ID: Joi.string().allow('').optional(),
  TERMII_CHANNEL: Joi.string().allow('').optional(),
})
  .custom((rawValue: unknown, helpers) => {
    const value = rawValue as EnvInput;
    const provider = (value.SMS_PROVIDER || 'twilio').toLowerCase();
    const exposeOtp = value.DEV_EXPOSE_OTP === 'true';

    const secrets = [
      value.JWT_SECRET,
      value.AUTH_DEVICE_IDENTIFIER_SECRET,
      value.NOTIFICATION_PAYLOAD_ENCRYPTION_KEY,
      value.AUTH_OTP_VERIFICATION_ENCRYPTION_KEY,
    ].filter((secret): secret is string => Boolean(secret));
    if (new Set(secrets).size !== secrets.length) {
      return helpers.message({
        custom:
          'JWT_SECRET, AUTH_DEVICE_IDENTIFIER_SECRET, NOTIFICATION_PAYLOAD_ENCRYPTION_KEY, and AUTH_OTP_VERIFICATION_ENCRYPTION_KEY must be distinct',
      });
    }

    if (value.NODE_ENV === 'production' && provider === 'dev') {
      return helpers.message({
        custom: 'SMS_PROVIDER=dev is not allowed when NODE_ENV=production',
      });
    }

    if (value.NODE_ENV === 'production' && value.LOG_FORMAT === 'text') {
      return helpers.message({
        custom: 'LOG_FORMAT=text is not allowed when NODE_ENV=production',
      });
    }

    if (value.NODE_ENV === 'production' && exposeOtp) {
      return helpers.message({
        custom: 'DEV_EXPOSE_OTP=true is not allowed when NODE_ENV=production',
      });
    }

    if (
      value.NODE_ENV === 'production' &&
      !isAbsolute(value.DELETION_LEDGER_PATH ?? '')
    ) {
      return helpers.message({
        custom:
          'DELETION_LEDGER_PATH must be an absolute path outside the database host when NODE_ENV=production',
      });
    }

    if (provider === 'twilio') {
      if (!value.TWILIO_ACCOUNT_SID) {
        return helpers.message({
          custom: 'TWILIO_ACCOUNT_SID is required when SMS_PROVIDER=twilio',
        });
      }

      if (!value.TWILIO_AUTH_TOKEN) {
        return helpers.message({
          custom: 'TWILIO_AUTH_TOKEN is required when SMS_PROVIDER=twilio',
        });
      }

      if (!value.TWILIO_FROM && !value.TWILIO_MESSAGING_SERVICE_SID) {
        return helpers.message({
          custom:
            'Set TWILIO_FROM or TWILIO_MESSAGING_SERVICE_SID when SMS_PROVIDER=twilio',
        });
      }
    }

    if (provider === 'termii') {
      if (!value.TERMII_API_KEY) {
        return helpers.message({
          custom: 'TERMII_API_KEY is required when SMS_PROVIDER=termii',
        });
      }

      if (!value.TERMII_SENDER_ID) {
        return helpers.message({
          custom: 'TERMII_SENDER_ID is required when SMS_PROVIDER=termii',
        });
      }
    }
    return value;
  }, 'sms provider validation')
  .unknown(true);
