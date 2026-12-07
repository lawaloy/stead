export type ApiErrorShape = {
  message: string;
  status?: number;
  details?: unknown;
  requestId?: string;
  /** Delay the server asked for in a Retry-After header, in milliseconds. */
  retryAfterMs?: number;
};

export class ApiError extends Error {
  status?: number;
  details?: unknown;
  requestId?: string;
  retryAfterMs?: number;

  constructor(input: ApiErrorShape) {
    super(input.message);
    this.name = 'ApiError';
    this.status = input.status;
    this.details = input.details;
    this.requestId = input.requestId;
    this.retryAfterMs = input.retryAfterMs;
  }
}
