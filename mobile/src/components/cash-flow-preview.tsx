import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { StableTextInput } from './stable-text-input';
import type { PlanForecast } from '../contracts/generated/types.gen';
import {
  type PlanEntry,
  type PreviewBalance,
  previewCashFlow,
  comparePurchase,
} from '../lib/cash-flow-preview';
import {
  formatKoboAsNaira,
  koboToNairaInput,
  dateInputToIso,
  shiftDateInput,
  formatTransactionDate,
  nairaInputToKobo,
} from '../lib/transactions';
import { HowThisWorks } from './how-this-works';
import { DateEntry } from './date-entry';
import { AMOUNT_KEYBOARD_ACCESSORY_ID } from './keyboard-done';
import { LineIcon } from './line-icon';
import { steadTheme } from '../theme';

type Draft = PlanEntry & { id: number; slot: number };

function describePlan(
  result: ReturnType<typeof previewCashFlow>,
  dated: boolean,
) {
  if (!result || result.error !== undefined) return result;
  const { firstGap, lowest, purchaseLimit } = result;
  if (dated) {
    if (!firstGap) {
      return {
        message: 'Everything listed still fits.',
        detail: `Lowest balance before payday: ${formatKoboAsNaira(lowest)}.`,
      };
    }
    const names = firstGap.names.join(', ') || 'opening balance';
    return {
      message: `${formatTransactionDate(firstGap.date)}: ${formatKoboAsNaira(firstGap.amount)} short for ${names}.`,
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

function ComparisonButton({
  title,
  onPress,
}: {
  title: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={styles.option}
    >
      <Text style={styles.optionText}>{title}</Text>
    </Pressable>
  );
}

export function CashFlowPreview({
  snapshot,
  today,
  initialEntries = [],
  savedForecast,
  initialPurchase = '',
}: {
  snapshot: PreviewBalance;
  today: string;
  initialEntries?: PlanEntry[];
  savedForecast?: PlanForecast | null;
  initialPurchase?: string;
}) {
  const seed = () =>
    initialEntries.map((entry, index) => ({
      ...entry,
      id: index,
      slot: index + 1,
    }));
  const [purchase, setPurchase] = useState(initialPurchase);
  const [bills, setBills] = useState('');
  const [entries, setEntries] = useState<Draft[]>(seed);
  const [editingId, setEditingId] = useState<number | null>(null);
  const nextId = useRef(initialEntries.length);
  const add = (kind: PlanEntry['kind']) => {
    const id = nextId.current++;
    setEntries((rows) => [
      ...rows,
      { id, slot: id + 1, kind, name: '', naira: '', date: '' },
    ]);
    setEditingId(id);
  };
  const update = (id: number, change: Partial<PlanEntry>) =>
    setEntries((rows) =>
      rows.map((row) => (row.id === id ? { ...row, ...change } : row)),
    );
  const reset = () => {
    setPurchase(initialPurchase);
    setBills('');
    setEntries(seed());
    setEditingId(null);
    nextId.current = initialEntries.length;
  };
  const plan = { snapshot, today, purchase, bills, entries };
  const projection = previewCashFlow(plan);
  const result = describePlan(projection, entries.length > 0);
  const recovery = comparePurchase(plan, projection);
  const later = recovery?.laterDate;
  const payday = entries
    .filter(
      (e) => e.kind === 'income' && e.date >= today && dateInputToIso(e.date),
    )
    .sort((a, b) => a.date.localeCompare(b.date))[0];

  return (
    <View style={styles.card}>
      <View style={styles.headerCopy}>
        <Text style={styles.subtitle}>
          Changes stay on this screen. Your saved plan is unchanged.
        </Text>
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
          <Text accessibilityLiveRegion="polite" style={styles.resultTitle}>
            {result.message}
          </Text>
          {result.detail ? (
            <Text style={styles.resultDetail}>{result.detail}</Text>
          ) : null}
        </View>
      ) : savedForecast ? (
        <View style={styles.result}>
          <Text style={styles.resultTitle}>
            {savedForecast.firstGap
              ? `Saved plan is short on ${formatTransactionDate(savedForecast.firstGap.date)}.`
              : 'Saved plan holds.'}
          </Text>
          <Text style={styles.resultDetail}>
            Lowest balance before payday:{' '}
            {formatKoboAsNaira(savedForecast.lowestKobo)}.
          </Text>
        </View>
      ) : null}
      {recovery && projection?.firstGap ? (
        <View style={styles.actionsBox}>
          <Text style={styles.label}>Ways to close the gap</Text>
          {recovery.remainingGap > 0 ? (
            <Text style={styles.subtitle}>
              Even without this purchase, the plan is short by{' '}
              {formatKoboAsNaira(recovery.remainingGap)} at its lowest point.
            </Text>
          ) : null}
          {projection.purchaseLimit > 0 ? (
            <ComparisonButton
              title={
                'Try ' + formatKoboAsNaira(projection.purchaseLimit) + ' today'
              }
              onPress={() =>
                setPurchase(koboToNairaInput(projection.purchaseLimit))
              }
            />
          ) : null}
          {later ? (
            <ComparisonButton
              title={'Move purchase to ' + formatTransactionDate(later)}
              onPress={() => {
                const id = nextId.current++;
                setEntries((rows) => [
                  ...rows,
                  {
                    id,
                    slot: id + 1,
                    kind: 'bill',
                    name: 'Purchase',
                    date: later,
                    naira: purchase,
                  },
                ]);
                setPurchase('');
              }}
            />
          ) : null}
          <ComparisonButton
            title="Compare without this purchase"
            onPress={() => setPurchase('')}
          />
        </View>
      ) : null}
      {payday ? (
        <View style={styles.actionsBox}>
          <Text style={styles.label}>
            What if {payday.name.trim() || 'income'} changes?
          </Text>
          {payday.date < '9999-12-25' ? (
            <ComparisonButton
              title="Delay by one week"
              onPress={() =>
                update(payday.id, { date: shiftDateInput(payday.date, 7) })
              }
            />
          ) : null}
          <ComparisonButton
            title="Miss this payment"
            onPress={() =>
              setEntries((rows) => rows.filter((row) => row.id !== payday.id))
            }
          />
        </View>
      ) : null}
      {savedForecast && result && !('error' in result) ? (
        <Text style={styles.subtitle}>
          Saved plan lowest balance before payday:{' '}
          {formatKoboAsNaira(savedForecast.lowestKobo)}.
        </Text>
      ) : null}
      <View style={styles.body}>
        <View style={styles.quickRow}>
          <View style={styles.quickField}>
            <Text style={styles.label}>Buy today</Text>
            <StableTextInput
              testID="preview-purchase"
              accessibilityLabel="Purchase price in naira"
              keyboardType="decimal-pad"
              inputAccessoryViewID={AMOUNT_KEYBOARD_ACCESSORY_ID}
              placeholder="0.00"
              style={styles.input}
              value={purchase}
              onChangeText={setPurchase}
            />
          </View>
          <View style={styles.quickField}>
            <Text style={styles.label}>Other bills</Text>
            <StableTextInput
              accessibilityLabel="Other upcoming bills in naira, optional"
              keyboardType="decimal-pad"
              inputAccessoryViewID={AMOUNT_KEYBOARD_ACCESSORY_ID}
              placeholder="Optional"
              style={styles.input}
              value={bills}
              onChangeText={setBills}
            />
          </View>
        </View>
        {[...entries]
          .sort((left, right) => {
            if (!left.date && !right.date) return left.slot - right.slot;
            if (!left.date) return 1;
            if (!right.date) return -1;
            return (
              left.date.localeCompare(right.date) || left.slot - right.slot
            );
          })
          .map((entry) => {
            const label = `${entry.kind === 'bill' ? 'Bill' : 'Income'} ${entry.slot}`;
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
                  {entry.date ? (
                    <View style={styles.tile}>
                      <Text style={styles.tileDay}>{entry.date.slice(8)}</Text>
                      <Text style={styles.tileMonth}>
                        {new Date(
                          `${entry.date}T00:00:00.000Z`,
                        ).toLocaleDateString('en-GB', {
                          month: 'short',
                          timeZone: 'UTC',
                        })}
                      </Text>
                    </View>
                  ) : null}
                  <View style={styles.itemMain}>
                    <Text style={styles.itemName}>{title}</Text>
                    <Text style={styles.itemMeta}>
                      {entry.kind === 'income' ? 'Payday' : 'Bill'}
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
                    <StableTextInput
                      accessibilityLabel={`${label} name`}
                      placeholder="Name (optional)"
                      value={entry.name}
                      style={styles.input}
                      onChangeText={(name) => update(entry.id, { name })}
                    />
                    <StableTextInput
                      accessibilityLabel={`${label} amount in naira`}
                      keyboardType="decimal-pad"
                      inputAccessoryViewID={AMOUNT_KEYBOARD_ACCESSORY_ID}
                      placeholder="Amount (₦)"
                      value={entry.naira}
                      style={styles.input}
                      onChangeText={(naira) => update(entry.id, { naira })}
                    />
                    <DateEntry
                      label={`${label} date`}
                      value={entry.date}
                      onChange={(date) => update(entry.id, { date })}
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
            <LineIcon
              name="plus"
              size={16}
              color={steadTheme.navy}
              strokeWidth={2.2}
            />
            <Text style={styles.secondaryText}>Add bill</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            style={styles.secondary}
            onPress={() => add('income')}
          >
            <LineIcon
              name="plus"
              size={16}
              color={steadTheme.navy}
              strokeWidth={2.2}
            />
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
        <HowThisWorks />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  actionsBox: { gap: 6 },
  option: {
    minHeight: 44,
    borderRadius: 12,
    padding: 12,
    backgroundColor: '#e3f4ef',
    justifyContent: 'center',
  },
  optionText: { color: '#124f48', fontWeight: '700' },
  card: {
    backgroundColor: steadTheme.surface,
    borderWidth: 1,
    borderColor: steadTheme.line,
    borderRadius: 22,
    padding: 16,
    gap: 8,
  },
  headerCopy: { gap: 2 },
  subtitle: { color: steadTheme.muted, lineHeight: 20 },
  body: { gap: 12, paddingTop: 4 },
  quickRow: { flexDirection: 'row', gap: 10 },
  quickField: { flex: 1, gap: 6 },
  label: { fontWeight: '800', color: steadTheme.navyDeep, lineHeight: 20 },
  input: {
    borderWidth: 1,
    borderColor: '#b7ad9c',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    color: steadTheme.ink,
    fontSize: 16,
    backgroundColor: steadTheme.white,
  },
  item: { borderTopWidth: 1, borderColor: steadTheme.line },
  itemRow: {
    minHeight: 60,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  tile: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: steadTheme.tile,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileDay: { color: steadTheme.ink, fontWeight: '800', fontSize: 16 },
  tileMonth: { color: steadTheme.muted, fontSize: 11, fontWeight: '700' },
  itemMain: { flex: 1, gap: 2 },
  itemName: { fontWeight: '800', color: steadTheme.navyDeep },
  itemMeta: { color: steadTheme.muted },
  itemAmount: { fontWeight: '800' },
  income: { color: steadTheme.good },
  cost: { color: steadTheme.navyDeep },
  editor: {
    gap: 8,
    padding: 10,
    marginBottom: 8,
    borderRadius: 14,
    backgroundColor: '#f7f1e6',
  },
  remove: { minHeight: 44, justifyContent: 'center' },
  removeText: { color: steadTheme.danger, fontWeight: '700' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  secondary: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 22,
    backgroundColor: steadTheme.mist,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  secondaryText: { color: steadTheme.navyDeep, fontWeight: '800' },
  result: {
    backgroundColor: steadTheme.navy,
    padding: 16,
    borderRadius: 20,
    gap: 4,
  },
  resultTitle: { color: steadTheme.white, fontWeight: '800', lineHeight: 22 },
  resultDetail: { color: steadTheme.heroMuted, lineHeight: 20 },
  short: { backgroundColor: '#8f3b32' },
  error: { color: steadTheme.danger },
});
