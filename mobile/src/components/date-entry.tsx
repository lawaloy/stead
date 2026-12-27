import React from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { steadTheme } from '../theme';

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const PARTIAL_DATE = /^(\d{0,4})-(\d{0,2})-(\d{0,2})$/;

const partsFromValue = (value: string) => {
  const iso = ISO_DATE.exec(value);
  if (iso) {
    return { year: iso[1], month: iso[2], day: iso[3] };
  }
  const partial = PARTIAL_DATE.exec(value);
  return {
    year: partial?.[1] ?? '',
    month: partial?.[2] ?? '',
    day: partial?.[3] ?? '',
  };
};

const publishDate = (day: string, month: string, year: string) => {
  if (!day && !month && !year) return '';
  if (day && month && year.length === 4) {
    return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  }
  // Keep incomplete typing unpadded so sibling fields stay empty and editable.
  return `${year}-${month}-${day}`;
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
  const parts = partsFromValue(value);
  const update = (next: Partial<typeof parts>) => {
    const merged = { ...parts, ...next };
    onChange(publishDate(merged.day, merged.month, merged.year));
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
          onChangeText={(day) =>
            update({ day: day.replace(/\D/g, '').slice(0, 2) })
          }
        />
        <TextInput
          accessibilityLabel={`${label} month`}
          keyboardType="number-pad"
          placeholder="Month"
          value={parts.month}
          maxLength={2}
          style={styles.input}
          onChangeText={(month) =>
            update({ month: month.replace(/\D/g, '').slice(0, 2) })
          }
        />
        <TextInput
          accessibilityLabel={`${label} year`}
          keyboardType="number-pad"
          placeholder="Year"
          value={parts.year}
          maxLength={4}
          style={[styles.input, styles.year]}
          onChangeText={(year) =>
            update({ year: year.replace(/\D/g, '').slice(0, 4) })
          }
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
