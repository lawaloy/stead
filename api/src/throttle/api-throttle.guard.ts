import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';

type Bucket = { count: number; resetAt: number };

@Injectable()
export class ApiThrottleGuard implements CanActivate {
  private readonly buckets = new Map<string, Bucket>();

  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    if (this.skip(request)) return true;

    const ttlMs = Number(
      process.env.API_THROTTLE_TTL_MS ??
        this.config.get<number>('API_THROTTLE_TTL_MS') ??
        60_000,
    );
    const limit = Number(
      process.env.API_THROTTLE_LIMIT ??
        this.config.get<number>('API_THROTTLE_LIMIT') ??
        120,
    );
    const now = Date.now();
    const key = this.keyFor(request);
    const current = this.buckets.get(key);
    const bucket =
      !current || current.resetAt <= now
        ? { count: 0, resetAt: now + ttlMs }
        : current;
    bucket.count += 1;
    this.buckets.set(key, bucket);

    const remaining = Math.max(0, limit - bucket.count);
    const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
    response.setHeader('X-RateLimit-Limit', String(limit));
    response.setHeader('X-RateLimit-Remaining', String(remaining));
    response.setHeader(
      'X-RateLimit-Reset',
      String(Math.ceil(bucket.resetAt / 1000)),
    );

    if (bucket.count > limit) {
      response.setHeader('Retry-After', String(retryAfter));
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: 'Too many requests. Retry after the indicated delay.',
          error: 'Too Many Requests',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return true;
  }

  private skip(request: Request) {
    const path = request.path || request.url || '';
    return path === '/health' || path === '/health/ready' || path === '/';
  }

  private keyFor(request: Request) {
    const forwarded = request.headers['x-forwarded-for'];
    const ip =
      (typeof forwarded === 'string' && forwarded.split(',')[0]?.trim()) ||
      request.ip ||
      request.socket.remoteAddress ||
      'unknown';
    return ip;
  }
}
