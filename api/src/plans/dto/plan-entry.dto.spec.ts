import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreatePlanEntryDto } from './create-plan-entry.dto';
import { UpdatePlanEntryDto } from './update-plan-entry.dto';

async function errors(Dto: new () => object, payload: Record<string, unknown>) {
  return validate(
    plainToInstance(Dto, payload, { enableImplicitConversion: true }),
  );
}

describe('Plan entry DTO validation', () => {
  const valid = {
    kind: 'essential',
    name: 'Rent share',
    amountKobo: 1000,
    dueOn: '2027-02-16',
    cadence: 'one_off',
  };

  it('accepts a complete create payload', async () => {
    await expect(errors(CreatePlanEntryDto, valid)).resolves.toEqual([]);
  });

  it('rejects unsafe amounts, unknown kinds, and invalid dates', async () => {
    expect(
      (await errors(CreatePlanEntryDto, { ...valid, amountKobo: 10.5 })).some(
        (error) => error.property === 'amountKobo',
      ),
    ).toBe(true);
    expect(
      (
        await errors(CreatePlanEntryDto, {
          ...valid,
          amountKobo: Number.MAX_SAFE_INTEGER + 1,
        })
      ).some((error) => error.property === 'amountKobo'),
    ).toBe(true);
    expect(
      (await errors(CreatePlanEntryDto, { ...valid, kind: 'bill' })).some(
        (error) => error.property === 'kind',
      ),
    ).toBe(true);
    expect(
      (
        await errors(CreatePlanEntryDto, { ...valid, dueOn: '16-02-2027' })
      ).some((error) => error.property === 'dueOn'),
    ).toBe(true);
    expect(
      (await errors(UpdatePlanEntryDto, { cadence: 'weekly' })).some(
        (error) => error.property === 'cadence',
      ),
    ).toBe(true);
  });
});
