import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { JwtUser } from '../auth/jwt-user.interface';
import { CreatePlanEntryDto } from './dto/create-plan-entry.dto';
import { PlanMatchDto } from './dto/plan-match.dto';
import { RecoveryApplyDto, RecoveryPreviewDto } from './dto/recovery.dto';
import { UpdatePlanEntryDto } from './dto/update-plan-entry.dto';
import { PlansService } from './plans.service';

@UseGuards(JwtAuthGuard)
@Controller('plan')
export class PlansController {
  constructor(private readonly plans: PlansService) {}

  @Get()
  getPlan(@Req() req: Request & { user: JwtUser }) {
    return this.plans.getPlan(req.user.userId);
  }

  @Post('recovery')
  previewRecovery(
    @Req() req: Request & { user: JwtUser },
    @Body() dto: RecoveryPreviewDto,
  ) {
    return this.plans.previewRecovery(req.user.userId, dto);
  }

  @Post('recovery/apply')
  applyRecovery(
    @Req() req: Request & { user: JwtUser },
    @Body() dto: RecoveryApplyDto,
  ) {
    return this.plans.applyRecovery(req.user.userId, dto);
  }

  @Post('entries')
  create(
    @Req() req: Request & { user: JwtUser },
    @Body() dto: CreatePlanEntryDto,
  ) {
    return this.plans.createEntry(req.user.userId, dto);
  }

  @Patch('entries/:id')
  update(
    @Req() req: Request & { user: JwtUser },
    @Param('id') id: string,
    @Body() dto: UpdatePlanEntryDto,
  ) {
    return this.plans.updateEntry(req.user.userId, id, dto);
  }

  @Delete('entries/:id')
  remove(@Req() req: Request & { user: JwtUser }, @Param('id') id: string) {
    return this.plans.deleteEntry(req.user.userId, id);
  }

  @Post('matches')
  confirmMatch(
    @Req() req: Request & { user: JwtUser },
    @Body() dto: PlanMatchDto,
  ) {
    return this.plans.confirmMatch(req.user.userId, dto);
  }

  @Post('matches/skip')
  skipMatch(
    @Req() req: Request & { user: JwtUser },
    @Body() dto: PlanMatchDto,
  ) {
    return this.plans.skipMatch(req.user.userId, dto);
  }

  @Delete('matches/:id')
  unmatch(@Req() req: Request & { user: JwtUser }, @Param('id') id: string) {
    return this.plans.unmatch(req.user.userId, id);
  }
}
