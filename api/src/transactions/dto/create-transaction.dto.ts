import { Type } from 'class-transformer';
import {
  IsDateString,
  Max,
  MinLength,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import type { CreateTransactionRequest } from '../../contracts/generated/types.gen';

export class CreateTransactionDto implements CreateTransactionRequest {
  @IsIn(['in', 'out'])
  direction!: 'in' | 'out';

  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  amountKobo!: number;

  @IsDateString()
  occurredAt!: string;

  @IsOptional()
  @Type(() => String)
  @IsString()
  goalId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(280)
  note?: string;
  @IsOptional() @IsString() @MinLength(1) cashAccountId?: string | null;
  @IsOptional() @IsString() @MaxLength(40) transferRef?: string | null;
}
