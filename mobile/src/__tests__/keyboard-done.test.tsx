import React from 'react';
import { Keyboard, Platform } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { KeyboardDoneAccessory } from '../components/keyboard-done';

describe('KeyboardDoneAccessory', () => {
  it('dismisses the iOS decimal keyboard from a Done button', async () => {
    await render(<KeyboardDoneAccessory />);
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(Keyboard.dismiss).toHaveBeenCalled();
  });

  it('renders nothing on Android', async () => {
    const platform = Platform as { OS: string };
    const original = platform.OS;
    platform.OS = 'android';
    await render(<KeyboardDoneAccessory />);
    expect(screen.queryByRole('button', { name: 'Done' })).toBeNull();
    platform.OS = original;
  });
});
