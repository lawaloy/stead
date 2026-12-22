import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import type { UpdatePlanEntryRequest } from '../../contracts/generated/types.gen';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export class UpdatePlanEntryDto implements UpdatePlanEntryRequest {
  @IsOptional()
  @IsIn(['income', 'essential', 'repayment', 'goal'])
  kind?: UpdatePlanEntryRequest['kind'];

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  amountKobo?: number;

  @IsOptional()
  @Matches(DATE_ONLY)
  startsOn?: string;

  @IsOptional()
  @Matches(DATE_ONLY)
  dueOn?: string;

  @IsOptional()
  @IsIn(['one_off', 'biweekly', 'monthly'])
  cadence?: UpdatePlanEntryRequest['cadence'];

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Matches(DATE_ONLY)
  endsOn?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  goalId?: string | null;
}
