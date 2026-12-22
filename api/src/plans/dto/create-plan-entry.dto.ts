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
} from 'class-validator';
import type { CreatePlanEntryRequest } from '../../contracts/generated/types.gen';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export class CreatePlanEntryDto implements CreatePlanEntryRequest {
  @IsIn(['income', 'essential', 'repayment', 'goal'])
  kind!: CreatePlanEntryRequest['kind'];

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name!: string;

  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  amountKobo!: number;

  @IsOptional()
  @Matches(DATE_ONLY)
  startsOn?: string;

  @Matches(DATE_ONLY)
  dueOn!: string;

  @IsIn(['one_off', 'biweekly', 'monthly'])
  cadence!: CreatePlanEntryRequest['cadence'];

  @IsOptional()
  @Matches(DATE_ONLY)
  endsOn?: string | null;

  @IsOptional()
  @IsString()
  @MinLength(1)
  goalId?: string | null;
}
