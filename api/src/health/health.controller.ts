import { Controller, Get, Res } from '@nestjs/common';
import type { Response } from 'express';
import { HealthService } from './health.service';

@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  /** Liveness: the process is serving HTTP. No dependencies are checked. */
  @Get()
  live() {
    return { status: 'ok' };
  }

  /**
   * Readiness: 503 only when the database is unreachable, so a load balancer
   * stops routing. Degraded queue or background work still returns 200 with
   * `status: "degraded"` for alerting without taking the API out of service.
   */
  @Get('ready')
  async ready(@Res({ passthrough: true }) response: Response) {
    const report = await this.health.readiness();
    if (report.status === 'unavailable') response.status(503);
    return report;
  }
}
