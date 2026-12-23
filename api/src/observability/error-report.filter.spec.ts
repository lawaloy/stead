import {
  BadRequestException,
  ServiceUnavailableException,
  type ArgumentsHost,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { ErrorReportFilter } from './error-report.filter';
import type { ErrorReporter } from './error-reporter';
import { runWithRequestId } from './request-context';

describe('ErrorReportFilter', () => {
  let capture: jest.Mock;
  let superCatch: jest.SpyInstance;
  let filter: ErrorReportFilter;

  const host = (route?: { path: string }) =>
    ({
      getType: () => 'http',
      switchToHttp: () => ({ getRequest: () => ({ route }) }),
    }) as unknown as ArgumentsHost;

  beforeEach(() => {
    capture = jest.fn().mockResolvedValue(undefined);
    superCatch = jest
      .spyOn(BaseExceptionFilter.prototype, 'catch')
      .mockImplementation(() => undefined);
    filter = new ErrorReportFilter({ capture } as unknown as ErrorReporter);
  });

  afterEach(() => jest.restoreAllMocks());

  it('reports unexpected errors with the route template and request ID', () => {
    const error = new Error('boom');
    runWithRequestId('request_1', () =>
      filter.catch(error, host({ path: '/goals/:id' })),
    );

    expect(capture).toHaveBeenCalledWith(error, {
      operation: 'http.request',
      requestId: 'request_1',
      route: '/goals/:id',
      statusCode: 500,
    });
    expect(superCatch).toHaveBeenCalledTimes(1);
  });

  it('reports 5xx HTTP exceptions and ignores client errors', () => {
    filter.catch(new ServiceUnavailableException(), host());
    filter.catch(new BadRequestException(), host({ path: '/goals' }));

    expect(capture).toHaveBeenCalledTimes(1);
    expect(capture).toHaveBeenCalledWith(
      expect.any(ServiceUnavailableException),
      expect.objectContaining({ route: 'unmatched', statusCode: 503 }),
    );
    expect(superCatch).toHaveBeenCalledTimes(2);
  });
});
