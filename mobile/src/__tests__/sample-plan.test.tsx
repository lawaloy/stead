import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SamplePlan } from '../components/sample-plan';

jest.mock('react-native-safe-area-context', () => {
  const ReactModule = jest.requireActual<typeof import('react')>('react');
  return {
    SafeAreaView: ({ children }: { children: React.ReactNode }) =>
      ReactModule.createElement('View', null, children),
  };
});

const press = (label: string) => fireEvent.press(screen.getByText(label));
describe('fictional plan comparisons', () => {
  it('checks that a smaller or later purchase really covers all commitments', async () => {
    await render(<SamplePlan onClose={jest.fn()} />);
    expect(
      screen.getByText(/Lowest balance before payday: ₦20,000.00/),
    ).toBeOnTheScreen();
    await press('Delay by one week');
    expect(
      screen.getByText(/23 Jan 2027: ₦40,000.00 short for Repayment/),
    ).toBeOnTheScreen();
    await press('Try ₦10,000.00 today');
    expect(screen.getByText('Everything listed still fits.')).toBeOnTheScreen();
    await press('Reset');
    await press('Delay by one week');
    await press('Move purchase to 28 Jan 2027');
    expect(screen.getByText('Everything listed still fits.')).toBeOnTheScreen();
    expect(screen.getByText('Purchase')).toBeOnTheScreen();
    await press('Reset');
    expect(screen.queryByText('Purchase')).toBeNull();
    await press('Miss this payment');
    expect(screen.getByText(/short by ₦290,000.00/)).toBeOnTheScreen();
    expect(screen.queryByText(/Move purchase/)).toBeNull();
  });
  it('makes an unsolved rent shortfall explicit even after removing the purchase', async () => {
    await render(<SamplePlan onClose={jest.fn()} />);
    await press('Try a smaller salary');
    expect(
      screen.getByText(/1 Feb 2027: ₦100,000.00 short for Rent/),
    ).toBeOnTheScreen();
    expect(screen.getByText(/short by ₦50,000.00/)).toBeOnTheScreen();
    expect(screen.queryByText(/Move purchase/)).toBeNull();
    await press('Compare without this purchase');
    expect(screen.getByText(/₦50,000.00 short for Rent/)).toBeOnTheScreen();
    await press('Restore original salary');
    expect(screen.getByText('Everything listed still fits.')).toBeOnTheScreen();
  });
});
