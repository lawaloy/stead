import { ArgumentsHost, Catch, HttpException, Inject } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import type { Request } from 'express';
import { ERROR_REPORTER, ErrorReporter } from './error-reporter';
import { getCorrelationId } from './request-context';

/** Reports unexpected (5xx) HTTP failures, then keeps Nest's default response. */
@Catch()
export class ErrorReportFilter extends BaseExceptionFilter {
  constructor(
    @Inject(ERROR_REPORTER) private readonly reporter: ErrorReporter,
  ) {
    super();
  }

  override catch(exception: unknown, host: ArgumentsHost) {
    const statusCode =
      exception instanceof HttpException ? exception.getStatus() : 500;
    if (statusCode >= 500 && host.getType() === 'http') {
      const request = host.switchToHttp().getRequest<Request>();
      const routePath = (request.route as { path?: unknown } | undefined)?.path;
      void this.reporter.capture(exception, {
        operation: 'http.request',
        requestId: getCorrelationId(),
        route: typeof routePath === 'string' ? routePath : 'unmatched',
        statusCode,
      });
    }
    super.catch(exception, host);
  }
}
