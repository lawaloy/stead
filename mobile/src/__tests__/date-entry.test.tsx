import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { DateEntry } from '../components/date-entry';

function Harness({ initial = '' }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <DateEntry label="Plan entry date" value={value} onChange={setValue} />
  );
}

describe('DateEntry', () => {
  it('keeps month and year empty while the day is typed first', async () => {
    await render(<Harness />);

    await fireEvent.changeText(
      screen.getByLabelText('Plan entry date day'),
      '15',
    );

    expect(screen.getByLabelText('Plan entry date day')).toHaveDisplayValue(
      '15',
    );
    expect(screen.getByLabelText('Plan entry date month')).toHaveDisplayValue(
      '',
    );
    expect(screen.getByLabelText('Plan entry date year')).toHaveDisplayValue(
      '',
    );

    await fireEvent.changeText(
      screen.getByLabelText('Plan entry date month'),
      '02',
    );
    await fireEvent.changeText(
      screen.getByLabelText('Plan entry date year'),
      '2027',
    );

    expect(screen.getByLabelText('Plan entry date day')).toHaveDisplayValue(
      '15',
    );
    expect(screen.getByLabelText('Plan entry date month')).toHaveDisplayValue(
      '02',
    );
    expect(screen.getByLabelText('Plan entry date year')).toHaveDisplayValue(
      '2027',
    );
  });

  it('shows an existing ISO date in day, month, and year fields', async () => {
    await render(<Harness initial="2027-02-16" />);

    expect(screen.getByLabelText('Plan entry date day')).toHaveDisplayValue(
      '16',
    );
    expect(screen.getByLabelText('Plan entry date month')).toHaveDisplayValue(
      '02',
    );
    expect(screen.getByLabelText('Plan entry date year')).toHaveDisplayValue(
      '2027',
    );
  });
});
