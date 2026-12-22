import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { DashboardStabilityOkResponse } from '../contracts/generated/types.gen';
import { type PlanEntry, previewCashFlow } from '../lib/cash-flow-preview';
import {
  formatKoboAsNaira,
  formatTransactionDate,
  nairaInputToKobo,
} from '../lib/transactions';
import { HowThisWorks } from './how-this-works';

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

const signedPreviewAmount = (entry: PlanEntry) => {
  const amount = nairaInputToKobo(entry.naira);
  const formatted =
    amount === null ? entry.naira || '—' : formatKoboAsNaira(amount);
  return `${entry.kind === 'income' ? '+' : '-'}${formatted}`;
};

export function CashFlowPreview({
  snapshot,
  today,
  initialEntries = [],
}: {
  snapshot: DashboardStabilityOkResponse;
  today: string;
  initialEntries?: PlanEntry[];
}) {
  const seed = () =>
    initialEntries.map((entry, index) => ({ ...entry, id: index }));
  const [expanded, setExpanded] = useState(false);
  const [purchase, setPurchase] = useState('');
  const [bills, setBills] = useState('');
  const [entries, setEntries] = useState<Draft[]>(seed);
  const [editingId, setEditingId] = useState<number | null>(null);
  const nextId = useRef(initialEntries.length);
  const add = (kind: PlanEntry['kind']) => {
    const id = nextId.current++;
    setEntries((rows) => [
      ...rows,
      { id, kind, name: '', naira: '', date: '' },
    ]);
    setEditingId(id);
  };
  const update = (id: number, change: Partial<PlanEntry>) =>
    setEntries((rows) =>
      rows.map((row) => (row.id === id ? { ...row, ...change } : row)),
    );
  const reset = () => {
    setPurchase('');
    setBills('');
    setEntries(seed());
    setEditingId(null);
    nextId.current = initialEntries.length;
  };
  const result = describePlan(
    previewCashFlow({ snapshot, today, purchase, bills, entries }),
    entries.length > 0,
  );

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel="Try a what-if"
        style={styles.header}
        onPress={() => setExpanded((value) => !value)}
      >
        <View style={styles.headerCopy}>
          <Text accessibilityRole="header" style={styles.heading}>
            Try a what-if
          </Text>
          <Text style={styles.subtitle}>
            Test a purchase or late payday without changing your saved plan
          </Text>
        </View>
        <Text style={styles.toggle}>{expanded ? 'Hide' : 'Show'}</Text>
      </Pressable>
      {expanded ? (
        <View style={styles.body}>
          <View style={styles.quickRow}>
            <View style={styles.quickField}>
              <Text style={styles.label}>Purchase today</Text>
              <TextInput
                accessibilityLabel="Purchase price in naira"
                keyboardType="decimal-pad"
                placeholder="0.00"
                style={styles.input}
                value={purchase}
                onChangeText={setPurchase}
              />
            </View>
            <View style={styles.quickField}>
              <Text style={styles.label}>Extra bills</Text>
              <TextInput
                accessibilityLabel="Other upcoming bills in naira, optional"
                keyboardType="decimal-pad"
                placeholder="0.00"
                style={styles.input}
                value={bills}
                onChangeText={setBills}
              />
            </View>
          </View>
          {entries.map((entry, index) => {
            const label = `${entry.kind === 'bill' ? 'Bill' : 'Income'} ${index + 1}`;
            const title = entry.name.trim() || label;
            const open = editingId === entry.id;
            return (
              <View key={entry.id} style={styles.item}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Adjust ${title}`}
                  style={styles.itemRow}
                  onPress={() =>
                    setEditingId((current) =>
                      current === entry.id ? null : entry.id,
                    )
                  }
                >
                  <View style={styles.itemMain}>
                    <Text style={styles.itemName}>{title}</Text>
                    <Text style={styles.itemMeta}>
                      {entry.date
                        ? formatTransactionDate(entry.date)
                        : 'Add a date'}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.itemAmount,
                      entry.kind === 'income' ? styles.income : styles.cost,
                    ]}
                  >
                    {signedPreviewAmount(entry)}
                  </Text>
                </Pressable>
                {open ? (
                  <View style={styles.editor}>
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
                    <Pressable
                      accessibilityLabel={`Remove ${label}`}
                      accessibilityRole="button"
                      style={styles.remove}
                      onPress={() => {
                        setEntries((rows) =>
                          rows.filter((row) => row.id !== entry.id),
                        );
                        setEditingId(null);
                      }}
                    >
                      <Text style={styles.removeText}>Remove</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            );
          })}
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              style={styles.secondary}
              onPress={() => add('bill')}
            >
              <Text style={styles.secondaryText}>Add bill</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              style={styles.secondary}
              onPress={() => add('income')}
            >
              <Text style={styles.secondaryText}>Add income</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Reset what-if"
              style={styles.secondary}
              onPress={reset}
            >
              <Text style={styles.secondaryText}>Reset</Text>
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
                <Text style={styles.subtitle}>{result.detail}</Text>
              ) : null}
            </View>
          ) : null}
          <HowThisWorks />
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
    borderRadius: 16,
    padding: 16,
    gap: 8,
  },
  header: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerCopy: { flex: 1, gap: 2 },
  heading: { fontWeight: '800', fontSize: 18, color: '#0f1c2f' },
  subtitle: { color: '#465874', lineHeight: 20 },
  toggle: { color: '#164fa2', fontWeight: '700' },
  body: { gap: 12, paddingTop: 4 },
  quickRow: { flexDirection: 'row', gap: 10 },
  quickField: { flex: 1, gap: 6 },
  label: { fontWeight: '700', color: '#25324a', lineHeight: 20 },
  input: {
    borderWidth: 1,
    borderColor: '#8595ad',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    color: '#0f1c2f',
    fontSize: 16,
  },
  item: { borderTopWidth: 1, borderColor: '#e6edf7' },
  itemRow: {
    minHeight: 52,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  itemMain: { flex: 1, gap: 2 },
  itemName: { fontWeight: '700', color: '#0f1c2f' },
  itemMeta: { color: '#465874' },
  itemAmount: { fontWeight: '800' },
  income: { color: '#0a7d29' },
  cost: { color: '#0f1c2f' },
  editor: { gap: 8, paddingBottom: 10 },
  remove: { minHeight: 44, justifyContent: 'center' },
  removeText: { color: '#ad1c1c', fontWeight: '700' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  secondary: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  secondaryText: { color: '#164fa2', fontWeight: '700' },
  result: { backgroundColor: '#e7f6ef', padding: 12, borderRadius: 8, gap: 4 },
  short: { backgroundColor: '#fff1db' },
  error: { color: '#ad1c1c' },
});
