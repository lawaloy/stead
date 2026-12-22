import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { DashboardStabilityOkResponse } from '../contracts/generated/types.gen';
import { type PlanEntry, previewCashFlow } from '../lib/cash-flow-preview';
import { formatKoboAsNaira, formatTransactionDate } from '../lib/transactions';

type Draft = PlanEntry & { id: number };

function describePlan(
  result: ReturnType<typeof previewCashFlow>,
  dated: boolean,
) {
  if (!result || result.error !== undefined) return result;
  const { firstGap, lowest, purchaseLimit } = result;
  if (dated) {
    if (!firstGap) {
      return {
        message: 'All listed commitments fit if income arrives as entered.',
        detail: `Smallest buffer: ${formatKoboAsNaira(lowest)}.`,
      };
    }
    const names = firstGap.names.join(', ') || 'opening balance';
    return {
      message: `First gap on ${formatTransactionDate(firstGap.date)}: ${formatKoboAsNaira(firstGap.amount)} short for ${names}.`,
      detail:
        purchaseLimit > 0
          ? `Reducing today’s purchase to ${formatKoboAsNaira(purchaseLimit)} would cover all listed commitments.`
          : `Largest gap: ${formatKoboAsNaira(-lowest)}. Try changing a cost or payment date.`,
      short: true,
    };
  }
  if (firstGap) {
    return {
      message: `You’d be ${formatKoboAsNaira(-lowest)} short of the target.`,
      detail:
        purchaseLimit > 0
          ? `A purchase of up to ${formatKoboAsNaira(purchaseLimit)} would keep the target covered.`
          : 'The tracked balance cannot cover the goal and these costs together.',
      short: true,
    };
  }
  return {
    message:
      lowest === 0
        ? 'You’d cover the target exactly, with nothing left over.'
        : `You’d have ${formatKoboAsNaira(lowest)} left above the target.`,
  };
}

export function CashFlowPreview({
  snapshot,
  today,
  initialEntries = [],
}: {
  snapshot: DashboardStabilityOkResponse;
  today: string;
  initialEntries?: PlanEntry[];
}) {
  const [purchase, setPurchase] = useState('');
  const [bills, setBills] = useState('');
  const [entries, setEntries] = useState<Draft[]>(() =>
    initialEntries.map((entry, index) => ({ ...entry, id: index })),
  );
  const nextId = useRef(initialEntries.length);
  const add = (kind: PlanEntry['kind']) => {
    const entry = { id: nextId.current++, kind, name: '', naira: '', date: '' };
    setEntries((rows) => [...rows, entry]);
  };
  const update = (id: number, change: Partial<PlanEntry>) =>
    setEntries((rows) =>
      rows.map((row) => (row.id === id ? { ...row, ...change } : row)),
    );
  const result = describePlan(
    previewCashFlow({ snapshot, today, purchase, bills, entries }),
    entries.length > 0,
  );

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.heading}>
        Try a plan
      </Text>
      <Text style={styles.help}>
        Try a purchase, bills or a late payday. This forecast starts from your
        saved plan. Scenario edits stay on this screen and never change the
        saved plan. Refresh reloads the saved plan.
      </Text>
      <Text style={styles.label}>Purchase today (₦, optional)</Text>
      <TextInput
        accessibilityLabel="Purchase price in naira"
        keyboardType="decimal-pad"
        placeholder="0.00"
        style={styles.input}
        value={purchase}
        onChangeText={setPurchase}
      />
      <Text style={styles.label}>
        Set aside now for other bills (₦, optional)
      </Text>
      <TextInput
        accessibilityLabel="Other upcoming bills in naira, optional"
        keyboardType="decimal-pad"
        placeholder="0.00"
        style={styles.input}
        value={bills}
        onChangeText={setBills}
      />
      <Text style={styles.help}>
        Count each cost once. Leave out the active goal and anything already
        recorded.
      </Text>
      {entries.length > 0 ? (
        <Text style={styles.help}>
          Goal savings stay protected. The rest of the target is due on the goal
          date. Bills come before income on the same day.
        </Text>
      ) : null}
      {entries.map((entry, index) => {
        const label = `${entry.kind === 'bill' ? 'Bill' : 'Income'} ${index + 1}`;
        return (
          <View key={entry.id} style={styles.entry}>
            <View style={styles.row}>
              <Text style={styles.label}>{label}</Text>
              <Pressable
                accessibilityLabel={`Remove ${label}`}
                accessibilityRole="button"
                style={styles.action}
                onPress={() =>
                  setEntries((rows) =>
                    rows.filter((row) => row.id !== entry.id),
                  )
                }
              >
                <Text style={styles.link}>Remove</Text>
              </Pressable>
            </View>
            <TextInput
              accessibilityLabel={`${label} name`}
              placeholder="Name (optional)"
              value={entry.name}
              style={styles.input}
              onChangeText={(name) => update(entry.id, { name })}
            />
            <TextInput
              accessibilityLabel={`${label} amount in naira`}
              keyboardType="decimal-pad"
              placeholder="Amount (₦)"
              value={entry.naira}
              style={styles.input}
              onChangeText={(naira) => update(entry.id, { naira })}
            />
            <TextInput
              accessibilityLabel={`${label} date`}
              placeholder="YYYY-MM-DD"
              value={entry.date}
              style={styles.input}
              onChangeText={(date) => update(entry.id, { date })}
            />
          </View>
        );
      })}
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          style={styles.action}
          onPress={() => add('bill')}
        >
          <Text style={styles.link}>Add dated bill</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          style={styles.action}
          onPress={() => add('income')}
        >
          <Text style={styles.link}>Add income</Text>
        </Pressable>
      </View>
      {result && 'error' in result ? (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={styles.error}
        >
          {result.error}
        </Text>
      ) : result ? (
        <View style={[styles.result, result.short && styles.short]}>
          <Text accessibilityLiveRegion="polite" style={styles.label}>
            {result.message}
          </Text>
          {result.detail ? (
            <Text style={styles.help}>{result.detail}</Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#dbe3f2',
    borderRadius: 12,
    padding: 14,
    gap: 8,
  },
  heading: { fontWeight: '800', fontSize: 18, color: '#0f1c2f' },
  label: { fontWeight: '700', color: '#25324a', lineHeight: 20 },
  help: { color: '#465874', lineHeight: 20 },
  input: {
    borderWidth: 1,
    borderColor: '#8595ad',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    color: '#0f1c2f',
    fontSize: 16,
  },
  result: { backgroundColor: '#e7f6ef', padding: 12, borderRadius: 8, gap: 4 },
  short: { backgroundColor: '#fff1db' },
  error: { color: '#ad1c1c' },
  entry: { borderTopWidth: 1, borderColor: '#dbe3f2', gap: 8 },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  action: { paddingHorizontal: 8, minHeight: 44, justifyContent: 'center' },
  link: { color: '#164fa2', fontWeight: '700' },
});
