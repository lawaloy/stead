import type { ArgumentsHost } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { ErrorReportFilter } from './error-report.filter';
import type { ErrorReporter } from './error-reporter';

describe('ErrorReportFilter non-HTTP hosts', () => {
  let capture: jest.Mock;
  let superCatch: jest.SpyInstance;
  let filter: ErrorReportFilter;

  beforeEach(() => {
    capture = jest.fn().mockResolvedValue(undefined);
    superCatch = jest
      .spyOn(BaseExceptionFilter.prototype, 'catch')
      .mockImplementation(() => undefined);
    filter = new ErrorReportFilter({ capture } as unknown as ErrorReporter);
  });

  afterEach(() => jest.restoreAllMocks());

  it.each([['ws'], ['rpc']])('does not report a 500 from a %s host', (type) => {
    const host = {
      getType: () => type,
      switchToHttp: () => ({
        getRequest: () => ({ route: { path: '/goals/:id' } }),
      }),
    } as unknown as ArgumentsHost;

    filter.catch(new Error('boom'), host);

    expect(capture).not.toHaveBeenCalled();
    expect(superCatch).toHaveBeenCalledTimes(1);
  });
});
