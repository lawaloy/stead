import React from 'react';
import {
  InputAccessoryView,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { steadTheme } from '../theme';

export const AMOUNT_KEYBOARD_ACCESSORY_ID = 'stead-amount-keyboard';

export function KeyboardDoneAccessory() {
  if (Platform.OS !== 'ios') return null;
  return (
    <InputAccessoryView nativeID={AMOUNT_KEYBOARD_ACCESSORY_ID}>
      <View style={styles.bar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Done"
          onPress={() => Keyboard.dismiss()}
          style={styles.done}
        >
          <Text style={styles.doneText}>Done</Text>
        </Pressable>
      </View>
    </InputAccessoryView>
  );
}

const styles = StyleSheet.create({
  bar: {
    alignItems: 'flex-end',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: steadTheme.mist,
    borderTopWidth: 1,
    borderTopColor: steadTheme.line,
  },
  done: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  doneText: { color: steadTheme.navy, fontWeight: '800', fontSize: 16 },
});
