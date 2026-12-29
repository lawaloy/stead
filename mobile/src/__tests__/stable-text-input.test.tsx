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
  it('keeps native text when the parent replays an earlier value', async () => {
    const view = await render(
      <StableTextInput
        accessibilityLabel="Stable field"
        value=""
        onChangeText={() => undefined}
      />,
    );

    await fireEvent.changeText(screen.getByLabelText('Stable field'), 'N');
    await view.rerender(
      <StableTextInput
        accessibilityLabel="Stable field"
        value="N"
        onChangeText={() => undefined}
      />,
    );
    await fireEvent.changeText(screen.getByLabelText('Stable field'), 'Native');
    await view.rerender(
      <StableTextInput
        accessibilityLabel="Stable field"
        value="N"
        onChangeText={() => undefined}
      />,
    );

    expect(screen.getByLabelText('Stable field')).toHaveProp('value', 'Native');
  });

  it('applies an intentional parent clear', async () => {
    await render(<ClearHarness />);
    await fireEvent.press(screen.getByRole('button', { name: 'Clear field' }));
    expect(screen.getByLabelText('Stable field')).toHaveProp('value', '');
  });
});
