-- A live SMS provider answered 2xx without a usable message ID. The message
-- may or may not have been delivered, and it is never retried automatically.
ALTER TYPE "NotificationJobStatus" ADD VALUE 'unconfirmed';
