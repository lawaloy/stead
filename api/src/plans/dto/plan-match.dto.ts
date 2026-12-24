import { IsString, Matches } from 'class-validator';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export class PlanMatchDto {
  @IsString()
  transactionId!: string;

  @IsString()
  planEntryId!: string;

  @Matches(DATE_ONLY)
  occurrenceOn!: string;
}
