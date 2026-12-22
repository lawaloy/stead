import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LineIcon } from './line-icon';
import { steadTheme } from '../theme';

export function HowThisWorks() {
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel="How this works"
        style={styles.toggle}
        onPress={() => setOpen((value) => !value)}
      >
        <Text style={styles.toggleText}>How this works</Text>
        <View style={styles.mark}>
          <LineIcon
            name={open ? 'minus' : 'plus'}
            size={16}
            color={steadTheme.blue}
            strokeWidth={2.2}
          />
        </View>
      </Pressable>
      {open ? (
        <View style={styles.body}>
          <Text style={styles.rule}>Goal savings stay protected.</Text>
          <Text style={styles.rule}>Same-day costs apply before income.</Text>
          <Text style={styles.rule}>Count each cost once.</Text>
          <Text style={styles.rule}>
            Leave out the active goal and anything already recorded.
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  toggle: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  toggleText: { color: steadTheme.navy, fontWeight: '800' },
  mark: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: steadTheme.mist,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { gap: 4, paddingBottom: 4 },
  rule: { color: steadTheme.muted, lineHeight: 20 },
});
