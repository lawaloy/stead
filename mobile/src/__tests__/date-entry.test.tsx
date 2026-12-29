import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import {
  DateEntry,
  formatDateChoice,
  shiftDateInput,
  shiftMonthInput,
} from '../components/date-entry';
import { todayDateInput } from '../lib/transactions';
import { chooseDate } from './choose-date';

function Harness({ initial = '' }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <DateEntry label="Plan entry date" value={value} onChange={setValue} />
  );
}

describe('DateEntry', () => {
  it('starts empty with a choose-a-date prompt', async () => {
    await render(<Harness />);
    expect(screen.getByText('Choose a date')).toBeOnTheScreen();
  });

  it('selects today, tomorrow, next week, and next month from chips', async () => {
    await render(<Harness />);
    const today = todayDateInput();

    await fireEvent.press(screen.getByLabelText('Plan entry date Today'));
    expect(screen.getByText(formatDateChoice(today))).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText('Plan entry date Tomorrow'));
    expect(
      screen.getByText(formatDateChoice(shiftDateInput(today, 1))),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText('Plan entry date Next week'));
    expect(
      screen.getByText(formatDateChoice(shiftDateInput(today, 7))),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText('Plan entry date Next month'));
    expect(
      screen.getByText(formatDateChoice(shiftMonthInput(today, 1))),
    ).toBeOnTheScreen();
  });

  it('opens the calendar and picks a specific day', async () => {
    await render(<Harness initial="2027-02-16" />);
    expect(screen.getByText('16 Feb 2027')).toBeOnTheScreen();

    await chooseDate('Plan entry date', '2027-03-01');
    expect(screen.getByText('1 Mar 2027')).toBeOnTheScreen();
  });

  it('moves the calendar backward across a year boundary', async () => {
    await render(<Harness initial="2027-01-15" />);
    await fireEvent.press(screen.getByLabelText('Plan entry date'));
    await fireEvent.press(
      screen.getByLabelText('Plan entry date previous year'),
    );
    expect(
      screen.getByLabelText('Plan entry date month 2026-01'),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Plan entry date next year'));
    await fireEvent.press(
      screen.getByLabelText('Plan entry date previous month'),
    );
    expect(
      screen.getByLabelText('Plan entry date month 2026-12'),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Plan entry date 2026-12-31'));
    expect(screen.getByText('31 Dec 2026')).toBeOnTheScreen();
  });

  it('clamps next-month chips onto shorter months', () => {
    expect(shiftMonthInput('2027-01-31', 1)).toBe('2027-02-28');
  });
});
