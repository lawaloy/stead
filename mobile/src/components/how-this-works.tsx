import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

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
        <Text style={styles.chevron}>{open ? 'Hide' : 'Show'}</Text>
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
  },
  toggleText: { color: '#164fa2', fontWeight: '700' },
  chevron: { color: '#465874', fontWeight: '600' },
  body: { gap: 4, paddingBottom: 4 },
  rule: { color: '#465874', lineHeight: 20 },
});
