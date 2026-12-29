import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { RecoveryApplyDto, RecoveryPreviewDto } from './recovery.dto';

describe('Recovery DTOs', () => {
  it('accepts a complete recovery preview and apply payload', async () => {
    const preview = plainToInstance(RecoveryPreviewDto, {
      kind: 'reduced_income',
      planEntryId: 'pay',
      amountKobo: 1000,
      purchaseKobo: 0,
    });
    await expect(validate(preview)).resolves.toEqual([]);
    const apply = plainToInstance(RecoveryApplyDto, {
      optionId: 'pause:food:2027-02-04',
      kind: 'existing_shortfall',
    });
    await expect(validate(apply)).resolves.toEqual([]);
  });

  it('rejects an unknown recovery kind', async () => {
    const preview = plainToInstance(RecoveryPreviewDto, { kind: 'other' });
    expect((await validate(preview)).length).toBeGreaterThan(0);
  });
});
