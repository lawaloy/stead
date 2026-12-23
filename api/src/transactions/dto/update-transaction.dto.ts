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
import type { UpdateTransactionRequest } from '../../contracts/generated/types.gen';

export class UpdateTransactionDto implements UpdateTransactionRequest {
  @IsOptional()
  @IsIn(['in', 'out'])
  direction?: 'in' | 'out';

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  amountKobo?: number;

  @IsOptional()
  @IsDateString()
  occurredAt?: string;

  @IsOptional()
  @IsString()
  goalId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(280)
  note?: string | null;
  @IsOptional() @IsString() @MinLength(1) cashAccountId?: string | null;
  @IsOptional() @IsString() @MaxLength(40) transferRef?: string | null;
}
