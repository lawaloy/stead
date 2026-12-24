import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SavedPlan } from '../components/saved-plan';
import { occurrenceToPreviewEntry } from '../lib/cash-flow-preview';
import type { PlanEntry } from '../contracts/generated/types.gen';

const entry: PlanEntry = {
  id: 'loan',
  userId: 'user_1',
  kind: 'repayment',
  name: 'Loan',
  amountKobo: 5_000_050,
  startsOn: '2027-02-16',
  dueOn: '2027-02-16',
  cadence: 'one_off',
  endsOn: null,
  goalId: null,
  createdAt: '2027-02-01T12:00:00.000Z',
  updatedAt: '2027-02-01T12:00:00.000Z',
};

describe('saved plan editor', () => {
  it('groups entries that share a date', async () => {
    await render(
      <SavedPlan
        entries={[
          entry,
          { ...entry, id: 'phone', name: 'Phone', amountKobo: 500_000 },
        ]}
        paused={false}
        forecast={null}
        saving={false}
        onCreate={jest.fn()}
        onUpdate={jest.fn()}
        onDelete={jest.fn()}
      />,
    );
    expect(screen.getAllByText('16').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Feb').length).toBeGreaterThan(0);
    expect(screen.getByText('Phone')).toBeOnTheScreen();
  });

  it('creates, edits and deletes entries and reports validation errors', async () => {
    const onCreate = jest.fn();
    const onUpdate = jest.fn();
    const onDelete = jest.fn();
    await render(
      <SavedPlan
        entries={[entry]}
        paused={false}
        forecast={{
          calculationVersion: 'cash-flow-preview-v2',
          today: '2027-02-01',
          horizonEnd: '2027-05-02',
          openingBalanceKobo: 24_000_000,
          remainingObligationKobo: 9_000_000,
          goalDueOn: '2027-02-08',
          occurrences: [],
          days: [],
          lowestKobo: 3_000_000,
          purchaseLimitKobo: 3_000_000,
        }}
        saving={false}
        error="Could not save the plan. Check the entry and retry."
        onCreate={onCreate}
        onUpdate={onUpdate}
        onDelete={onDelete}
      />,
    );

    expect(screen.getByText('-₦50,000.50')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Plan entry name')).toBeNull();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Add plan entry' }),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Save entry' }));
    expect(
      screen.getByText('Enter a name for this plan entry.'),
    ).toBeOnTheScreen();

    await fireEvent.changeText(
      screen.getByLabelText('Plan entry name'),
      'Rent',
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Save entry' }));
    expect(
      screen.getByText(
        'Enter a positive amount with up to two decimal places.',
      ),
    ).toBeOnTheScreen();

    await fireEvent.changeText(
      screen.getByLabelText('Plan entry amount in naira'),
      '12000',
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Save entry' }));
    expect(
      screen.getByText('Enter a valid date using YYYY-MM-DD.'),
    ).toBeOnTheScreen();
    await fireEvent.changeText(
      screen.getByLabelText('Plan entry date day'),
      '1',
    );
    await fireEvent.changeText(
      screen.getByLabelText('Plan entry date day'),
      '',
    );
    await fireEvent.changeText(
      screen.getByLabelText('Plan entry date month'),
      '',
    );
    await fireEvent.changeText(
      screen.getByLabelText('Plan entry date year'),
      '',
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Kind Income' }));
    await fireEvent.press(
      screen.getByRole('button', { name: 'Cadence Monthly' }),
    );
    await fireEvent.changeText(
      screen.getByLabelText('Plan entry date day'),
      '15',
    );
    await fireEvent.changeText(
      screen.getByLabelText('Plan entry date month'),
      '02',
    );
    await fireEvent.changeText(
      screen.getByLabelText('Plan entry date year'),
      '2027',
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Save entry' }));
    expect(onCreate).toHaveBeenCalledWith({
      kind: 'income',
      name: 'Rent',
      amountKobo: 1_200_000,
      dueOn: '2027-02-15',
      startsOn: '2027-02-15',
      cadence: 'monthly',
    });

    await fireEvent.press(
      screen.getByRole('button', { name: 'Loan, -₦50,000.50' }),
    );
    await fireEvent.changeText(
      screen.getByLabelText('Plan entry name'),
      'Car loan',
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(onUpdate).toHaveBeenCalledWith(
      'loan',
      expect.objectContaining({ name: 'Car loan', amountKobo: 5_000_050 }),
    );

    await fireEvent.press(
      screen.getByRole('button', { name: 'Loan, -₦50,000.50' }),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Delete Loan' }));
    expect(onDelete).toHaveBeenCalledWith('loan');
    expect(screen.queryByLabelText('Plan entry name')).toBeNull();
    await fireEvent.press(
      screen.getByRole('button', { name: 'How this works' }),
    );
    expect(screen.getByText('Count each cost once.')).toBeOnTheScreen();
  });

  it('maps saved occurrences into preview bills and income, including kobo fractions', () => {
    expect(
      occurrenceToPreviewEntry({
        kind: 'repayment',
        name: 'Loan',
        date: '2027-02-16',
        amountKobo: 5_000_050,
      }),
    ).toEqual({
      kind: 'bill',
      name: 'Loan',
      date: '2027-02-16',
      naira: '50000.50',
    });
    expect(
      occurrenceToPreviewEntry({
        kind: 'income',
        name: 'Salary',
        date: '2027-02-15',
        amountKobo: 10_000_000,
      }).kind,
    ).toBe('income');
  });
});
