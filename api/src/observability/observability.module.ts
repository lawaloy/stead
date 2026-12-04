import { Global, Module } from '@nestjs/common';
import { metrics } from '@opentelemetry/api';
import { APP_FILTER } from '@nestjs/core';
import { ERROR_REPORTER, ErrorReporter } from './error-reporter';
import { ErrorReportFilter } from './error-report.filter';
import { OBSERVABILITY_METRICS, ObservabilityMetrics } from './metrics';

@Global()
@Module({
  providers: [
    {
      provide: OBSERVABILITY_METRICS,
      useFactory: () =>
        new ObservabilityMetrics(metrics.getMeter('stead-api', '1.0.0')),
    },
    { provide: ERROR_REPORTER, useFactory: () => new ErrorReporter() },
    { provide: APP_FILTER, useClass: ErrorReportFilter },
  ],
  exports: [OBSERVABILITY_METRICS, ERROR_REPORTER],
})
export class ObservabilityModule {}
