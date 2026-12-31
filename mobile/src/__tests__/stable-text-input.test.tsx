import React, { useState } from 'react';
import { Pressable, Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StableTextInput } from '../components/stable-text-input';

function ClearHarness() {
  const [value, setValue] = useState('Native journey goal');
  return (
    <>
      <StableTextInput
        accessibilityLabel="Stable field"
        value={value}
        onChangeText={setValue}
      />
      <Pressable accessibilityRole="button" onPress={() => setValue('')}>
        <Text>Clear field</Text>
      </Pressable>
    </>
  );
}

describe('StableTextInput', () => {
  it('keeps a native typing burst until the parent catches up, then accepts edits', async () => {
    const onChangeText = jest.fn();
    const field = (value: string) => (
      <StableTextInput
        accessibilityLabel="Stable field"
        value={value}
        onChangeText={onChangeText}
      />
    );
    const view = await render(field(''));

    // Both iOS events can arrive before the parent renders the first character.
    await fireEvent.changeText(screen.getByLabelText('Stable field'), 'N');
    await fireEvent.changeText(screen.getByLabelText('Stable field'), 'Native');
    expect(onChangeText).toHaveBeenLastCalledWith('Native');

    await view.rerender(field('N'));
    expect(screen.getByLabelText('Stable field')).toHaveProp('value', 'Native');
    await view.rerender(field(''));
    expect(screen.getByLabelText('Stable field')).toHaveProp('value', 'Native');

    await view.rerender(field('Native'));
    await view.rerender(field('N'));
    expect(screen.getByLabelText('Stable field')).toHaveProp('value', 'N');
    expect(onChangeText).toHaveBeenCalledTimes(2);
  });

  it('leaves an uncontrolled field under native control after typing', async () => {
    await render(
      <StableTextInput accessibilityLabel="Account name" defaultValue="Cash" />,
    );
    await fireEvent.changeText(
      screen.getByLabelText('Account name'),
      'Cash box',
    );
    expect(screen.getByLabelText('Account name')).toHaveProp(
      'value',
      undefined,
    );
  });

  it('applies an intentional parent clear', async () => {
    await render(<ClearHarness />);
    await fireEvent.press(screen.getByRole('button', { name: 'Clear field' }));
    expect(screen.getByLabelText('Stable field')).toHaveProp('value', '');
  });
});
