import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
} from 'class-validator';

export class RecoveryPreviewDto {
  @IsIn(['existing_shortfall', 'missed_income', 'reduced_income'])
  kind!: 'existing_shortfall' | 'missed_income' | 'reduced_income';

  @IsOptional()
  @IsString()
  @MinLength(1)
  planEntryId?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  amountKobo?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  purchaseKobo?: number;
}

export class RecoveryApplyDto {
  @IsString()
  @MinLength(1)
  optionId!: string;

  @IsIn(['existing_shortfall', 'missed_income', 'reduced_income'])
  kind!: 'existing_shortfall' | 'missed_income' | 'reduced_income';

  @IsOptional()
  @IsString()
  @MinLength(1)
  planEntryId?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  amountKobo?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  purchaseKobo?: number;
}
