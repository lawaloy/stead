import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { dateInputToIso, todayDateInput } from '../lib/transactions';
import { steadTheme } from '../theme';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const pad = (value: number) => String(value).padStart(2, '0');

const isoFromUtc = (date: Date) =>
  `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;

const utcDate = (iso: string) => new Date(`${iso}T12:00:00.000Z`);

export const shiftDateInput = (iso: string, days: number) => {
  const date = utcDate(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return isoFromUtc(date);
};

export const shiftMonthInput = (iso: string, months: number) => {
  const date = utcDate(iso);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const lastDay = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
  ).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return isoFromUtc(date);
};

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
const LONG_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const formatDateChoice = (iso: string) => {
  const date = utcDate(iso);
  return `${date.getUTCDate()} ${SHORT_MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
};

const monthLabel = (year: number, monthIndex: number) =>
  `${LONG_MONTHS[monthIndex]} ${year}`;

const monthCells = (year: number, monthIndex: number) => {
  const firstWeekday = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const cells: (string | null)[] = Array.from(
    { length: firstWeekday },
    () => null,
  );
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(`${year}-${pad(monthIndex + 1)}-${pad(day)}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
};

const cursorFromValue = (value: string, today: string) => {
  const iso = dateInputToIso(value) ? value : today;
  const date = utcDate(iso);
  return { year: date.getUTCFullYear(), monthIndex: date.getUTCMonth() };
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
  const today = todayDateInput();
  const selected = dateInputToIso(value) ? value : '';
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(() => cursorFromValue(value, today));
  const chips = useMemo(
    () => [
      { name: 'Today', iso: today },
      { name: 'Tomorrow', iso: shiftDateInput(today, 1) },
      { name: 'Next week', iso: shiftDateInput(today, 7) },
      { name: 'Next month', iso: shiftMonthInput(today, 1) },
    ],
    [today],
  );
  const cells = monthCells(cursor.year, cursor.monthIndex);

  const choose = (iso: string) => {
    onChange(iso);
    setCursor(cursorFromValue(iso, today));
    setOpen(false);
  };

  const moveMonth = (delta: number) => {
    const next = new Date(Date.UTC(cursor.year, cursor.monthIndex + delta, 1));
    setCursor({
      year: next.getUTCFullYear(),
      monthIndex: next.getUTCMonth(),
    });
  };

  const moveYear = (delta: number) => {
    setCursor((current) => ({
      year: current.year + delta,
      monthIndex: current.monthIndex,
    }));
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.chips}>
        {chips.map((chip) => {
          const active = selected === chip.iso;
          return (
            <Pressable
              key={chip.name}
              accessibilityRole="button"
              accessibilityLabel={`${label} ${chip.name}`}
              accessibilityState={{ selected: active }}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => choose(chip.iso)}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {chip.name}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ expanded: open }}
        style={styles.choice}
        onPress={() => {
          setCursor(cursorFromValue(selected || today, today));
          setOpen((current) => !current);
        }}
      >
        <Text style={styles.choiceText}>
          {selected ? formatDateChoice(selected) : 'Choose a date'}
        </Text>
        <Text style={styles.choiceHint}>{open ? 'Close' : 'Calendar'}</Text>
      </Pressable>
      {open ? (
        <View style={styles.calendar}>
          <View style={styles.monthRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${label} previous year`}
              style={styles.monthNav}
              onPress={() => moveYear(-1)}
            >
              <Text style={styles.monthNavText}>«</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${label} previous month`}
              style={styles.monthNav}
              onPress={() => moveMonth(-1)}
            >
              <Text style={styles.monthNavText}>‹</Text>
            </Pressable>
            <Text
              accessibilityLabel={`${label} month ${cursor.year}-${pad(cursor.monthIndex + 1)}`}
              style={styles.monthTitle}
            >
              {monthLabel(cursor.year, cursor.monthIndex)}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${label} next month`}
              style={styles.monthNav}
              onPress={() => moveMonth(1)}
            >
              <Text style={styles.monthNavText}>›</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${label} next year`}
              style={styles.monthNav}
              onPress={() => moveYear(1)}
            >
              <Text style={styles.monthNavText}>»</Text>
            </Pressable>
          </View>
          <View style={styles.weekRow}>
            {WEEKDAYS.map((day, index) => (
              <Text key={`${day}-${index}`} style={styles.weekday}>
                {day}
              </Text>
            ))}
          </View>
          <View style={styles.grid}>
            {cells.map((iso, index) =>
              iso ? (
                <Pressable
                  key={iso}
                  accessibilityRole="button"
                  accessibilityLabel={`${label} ${iso}`}
                  accessibilityState={{ selected: selected === iso }}
                  style={[styles.day, selected === iso && styles.dayActive]}
                  onPress={() => choose(iso)}
                >
                  <Text
                    style={[
                      styles.dayText,
                      selected === iso && styles.dayTextActive,
                    ]}
                  >
                    {String(Number(iso.slice(8)))}
                  </Text>
                </Pressable>
              ) : (
                <View key={`empty-${index}`} style={styles.day} />
              ),
            )}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  label: { color: steadTheme.muted, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: steadTheme.line,
    backgroundColor: steadTheme.surface,
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: steadTheme.navy,
    borderColor: steadTheme.navy,
  },
  chipText: { color: steadTheme.navyDeep, fontWeight: '700' },
  chipTextActive: { color: steadTheme.white },
  choice: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: steadTheme.line,
    borderRadius: 14,
    paddingHorizontal: 14,
    backgroundColor: steadTheme.white,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  choiceText: { color: steadTheme.ink, fontSize: 16, fontWeight: '700' },
  choiceHint: { color: steadTheme.blue, fontWeight: '700' },
  calendar: {
    borderWidth: 1,
    borderColor: steadTheme.line,
    borderRadius: 18,
    padding: 12,
    gap: 10,
    backgroundColor: steadTheme.surface,
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  monthNav: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: steadTheme.mist,
  },
  monthNavText: { color: steadTheme.navy, fontSize: 24, fontWeight: '700' },
  monthTitle: {
    flex: 1,
    textAlign: 'center',
    color: steadTheme.navyDeep,
    fontWeight: '800',
    fontSize: 16,
  },
  weekRow: { flexDirection: 'row' },
  weekday: {
    width: '14.28%',
    textAlign: 'center',
    color: steadTheme.muted,
    fontWeight: '700',
    fontSize: 12,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  day: {
    width: '14.28%',
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  dayActive: { backgroundColor: steadTheme.navy },
  dayText: { color: steadTheme.ink, fontWeight: '700' },
  dayTextActive: { color: steadTheme.white },
});
