import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { JwtUser } from '../auth/jwt-user.interface';
import type {
  BalanceInput,
  SeparatePaymentsRequest,
} from '../contracts/generated/types.gen';
import { PrismaService } from '../prisma/prisma.service';
import { readLedger, utcDate } from './ledger';

type Session = Request & { user: JwtUser };

class BalanceDto implements BalanceInput {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Matches(/\S/)
  id?: string;
  @Type(() => Object)
  @IsString()
  @Matches(/\S/)
  @MaxLength(60)
  name!: string;
  @IsIn(['NGN']) currency!: 'NGN';
  @Matches(/^\d{4}-\d{2}-\d{2}$/) openingOn!: string;
  // Preserve the input type. Implicit numeric conversion turns blanks and false into zero.
  @Type(() => Object)
  @IsInt()
  @Min(Number.MIN_SAFE_INTEGER)
  @Max(Number.MAX_SAFE_INTEGER)
  openingKobo!: number;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) checkedOn!: string;
  @Type(() => Object)
  @IsInt()
  @Min(Number.MIN_SAFE_INTEGER)
  @Max(Number.MAX_SAFE_INTEGER)
  closingKobo!: number;
  @IsIn(['complete', 'incomplete']) coverage!: 'complete' | 'incomplete';
}
class PaymentsDto implements SeparatePaymentsRequest {
  @IsArray()
  @ArrayMinSize(2)
  @ArrayUnique()
  @IsString({ each: true })
  ids!: string[];
}
function calendarDate(value: string) {
  const date = new Date(value + 'T00:00:00.000Z');
  if (
    !Number.isFinite(date.getTime()) ||
    utcDate(date) !== value ||
    date.getUTCFullYear() === 0
  )
    throw new BadRequestException('Use valid calendar dates.');
  return date;
}

@Controller('balances')
@UseGuards(JwtAuthGuard)
export class BalancesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async get(@Req() req: Session) {
    const { sheet } = await this.prisma.$transaction(
      (db) => readLedger(db, req.user.userId, new Date()),
      { isolationLevel: 'RepeatableRead' },
    );
    return sheet;
  }

  @Post()
  async save(@Req() req: Session, @Body() input: BalanceDto) {
    const userId = req.user.userId;
    const { id, ...fields } = input;
    const openingOn = calendarDate(input.openingOn);
    const checkedOn = calendarDate(input.checkedOn);
    if (openingOn > checkedOn || input.checkedOn > utcDate(new Date()))
      throw new BadRequestException(
        'Check the dates. The opening must be on or before the closing date, through today.',
      );
    const data = {
      ...fields,
      name: fields.name.trim(),
      openingOn,
      checkedOn,
      openingKobo: BigInt(input.openingKobo),
      closingKobo: BigInt(input.closingKobo),
    };
    try {
      if (id) {
        const result = await this.prisma.cashAccount.updateMany({
          where: { userId, id },
          data,
        });
        if (!result.count) throw new NotFoundException('Account not found.');
      } else {
        await this.prisma.cashAccount.create({ data: { ...data, userId } });
      }
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw new ConflictException('Choose a different account name.');
      throw error;
    }
    return { ok: true };
  }

  @Patch()
  async keep(@Req() req: Session, @Body() input: PaymentsDto) {
    const userId = req.user.userId;
    return this.prisma.$transaction(
      async (db) => {
        const { sheet } = await readLedger(db, userId, new Date());
        const ids = new Set(input.ids);
        const current = sheet.possibleDuplicates.some(
          (group) =>
            group.length === ids.size && group.every((row) => ids.has(row.id)),
        );
        if (!current)
          throw new ConflictException(
            'Payments have changed. Refresh and review them again.',
          );
        await db.transaction.updateMany({
          where: { userId, id: { in: input.ids } },
          data: { distinctPayment: true },
        });
        return { ok: true };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
}
