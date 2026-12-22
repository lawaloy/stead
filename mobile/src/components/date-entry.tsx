import React from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { steadTheme } from '../theme';

const partsFromIso = (value: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return {
    year: match?.[1] ?? '',
    month: match?.[2] ?? '',
    day: match?.[3] ?? '',
  };
};

const joinDate = (day: string, month: string, year: string) => {
  if (!day && !month && !year) return '';
  return `${year.padStart(4, '0')}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
};

export function DateEntry({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
}) {
  const parts = partsFromIso(value);
  const update = (next: Partial<typeof parts>) => {
    const merged = { ...parts, ...next };
    onChange(joinDate(merged.day, merged.month, merged.year));
  };
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>Date</Text>
      <View style={styles.row}>
        <TextInput
          accessibilityLabel={`${label} day`}
          keyboardType="number-pad"
          placeholder="Day"
          value={parts.day}
          maxLength={2}
          style={styles.input}
          onChangeText={(day) => update({ day: day.replace(/\D/g, '') })}
        />
        <TextInput
          accessibilityLabel={`${label} month`}
          keyboardType="number-pad"
          placeholder="Month"
          value={parts.month}
          maxLength={2}
          style={styles.input}
          onChangeText={(month) => update({ month: month.replace(/\D/g, '') })}
        />
        <TextInput
          accessibilityLabel={`${label} year`}
          keyboardType="number-pad"
          placeholder="Year"
          value={parts.year}
          maxLength={4}
          style={[styles.input, styles.year]}
          onChangeText={(year) => update({ year: year.replace(/\D/g, '') })}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: { color: steadTheme.muted, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    borderWidth: 1,
    borderColor: '#d9d4c8',
    borderRadius: 14,
    paddingHorizontal: 8,
    color: steadTheme.ink,
    fontSize: 16,
    backgroundColor: steadTheme.white,
  },
  year: { flex: 1.2 },
});
