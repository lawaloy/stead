export const NOTIFICATION_PUBLISHER = Symbol('NOTIFICATION_PUBLISHER');

export interface OtpRequestedPayload {
  phone: string;
  otp: string;
}

export interface OtpRequestedInput {
  userId: string;
  otpCodeId: string;
  dedupeKey: string;
  payload: OtpRequestedPayload;
}

export interface LegacyOtpRequestInput {
  userId: string;
  otpCodeId: string;
  dedupeKey: string;
  requestedAt: Date;
  expiresAt: Date;
}

export type ReadinessAlertType =
  | 'weekly.summary'
  | 'risk.alert'
  | 'risk.recovery'
  | 'forecast.shortfall'
  | 'forecast.recovery';

export interface ReadinessAlertPayload {
  phone: string;
  body: string;
}

export interface ReadinessAlertInput {
  type: ReadinessAlertType;
  payload: ReadinessAlertPayload;
  userId: string;
  goalId: string;
  dedupeKey: string;
}

export interface NotificationPublisher {
  publishOtpRequested(input: OtpRequestedInput): Promise<void>;
  isOtpRequestEnqueued(dedupeKey: string, otpCodeId: string): Promise<boolean>;
  adoptLegacyOtpRequest(input: LegacyOtpRequestInput): Promise<boolean>;
  publishReadinessAlert(input: ReadinessAlertInput): Promise<boolean>;
}
