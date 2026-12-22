import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type {
  PlanCadence,
  PlanEntry,
  PlanEntryKind,
} from '../contracts/generated/types.gen';
import {
  dateInputToIso,
  formatKoboAsNaira,
  koboToNairaInput,
  nairaInputToKobo,
} from '../lib/transactions';

const KINDS: PlanEntryKind[] = ['income', 'essential', 'repayment', 'goal'];
const CADENCES: PlanCadence[] = ['one_off', 'biweekly', 'monthly'];

const kindLabel = (kind: PlanEntryKind) =>
  kind === 'income'
    ? 'Income'
    : kind === 'essential'
      ? 'Essential'
      : kind === 'repayment'
        ? 'Repayment'
        : 'Goal';

const cadenceLabel = (cadence: PlanCadence) =>
  cadence === 'one_off'
    ? 'One-off'
    : cadence === 'biweekly'
      ? 'Biweekly'
      : 'Monthly';

type Draft = {
  kind: PlanEntryKind;
  name: string;
  naira: string;
  date: string;
  cadence: PlanCadence;
};

const emptyDraft = (): Draft => ({
  kind: 'essential',
  name: '',
  naira: '',
  date: '',
  cadence: 'one_off',
});

export function SavedPlan({
  entries,
  paused,
  saving,
  error,
  onCreate,
  onUpdate,
  onDelete,
}: {
  entries: PlanEntry[];
  paused: boolean;
  saving: boolean;
  error?: string;
  onCreate: (input: {
    kind: PlanEntryKind;
    name: string;
    amountKobo: number;
    dueOn: string;
    startsOn: string;
    cadence: PlanCadence;
  }) => Promise<void> | void;
  onUpdate: (
    id: string,
    input: {
      kind: PlanEntryKind;
      name: string;
      amountKobo: number;
      dueOn: string;
      startsOn: string;
      cadence: PlanCadence;
    },
  ) => Promise<void> | void;
  onDelete: (id: string) => Promise<void> | void;
}) {
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string>();

  const parseDraft = () => {
    const name = draft.name.trim();
    const amountKobo = nairaInputToKobo(draft.naira);
    if (!name) return { error: 'Enter a name for this plan entry.' };
    if (amountKobo === null) {
      return {
        error: 'Enter a positive amount with up to two decimal places.',
      };
    }
    if (!dateInputToIso(draft.date)) {
      return { error: 'Enter a valid date using YYYY-MM-DD.' };
    }
    return {
      kind: draft.kind,
      name,
      amountKobo,
      dueOn: draft.date,
      startsOn: draft.date,
      cadence: draft.cadence,
    };
  };

  const submit = async () => {
    const parsed = parseDraft();
    if ('error' in parsed) {
      setFormError(parsed.error);
      return;
    }
    setFormError(undefined);
    if (editingId) await onUpdate(editingId, parsed);
    else await onCreate(parsed);
    setDraft(emptyDraft());
    setEditingId(null);
  };

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.heading}>
        Saved plan
      </Text>
      <Text style={styles.help}>
        Save income, essentials, repayments and extra goals so this plan reopens
        across sessions. Leave out the active goal and anything already
        recorded.
      </Text>
      {paused ? (
        <Text accessibilityLiveRegion="polite" style={styles.help}>
          Forecast paused until balances are checked. You can still view, add,
          edit and delete saved plan entries.
        </Text>
      ) : null}
      {entries.map((entry) => (
        <View key={entry.id} style={styles.entry}>
          <Text style={styles.label}>
            {kindLabel(entry.kind)} · {entry.name}
          </Text>
          <Text>
            {formatKoboAsNaira(entry.amountKobo)} on {entry.dueOn} ·{' '}
            {cadenceLabel(entry.cadence)}
          </Text>
          <View style={styles.row}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Edit ${entry.name}`}
              style={styles.action}
              onPress={() => {
                setEditingId(entry.id);
                setDraft({
                  kind: entry.kind,
                  name: entry.name,
                  naira: koboToNairaInput(entry.amountKobo),
                  date: entry.dueOn,
                  cadence: entry.cadence,
                });
              }}
            >
              <Text style={styles.link}>Edit</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Delete ${entry.name}`}
              style={styles.action}
              onPress={() => onDelete(entry.id)}
            >
              <Text style={styles.link}>Delete</Text>
            </Pressable>
          </View>
        </View>
      ))}
      <Text style={styles.label}>
        {editingId ? 'Edit plan entry' : 'Add plan entry'}
      </Text>
      <View style={styles.row}>
        {KINDS.map((kind) => (
          <Pressable
            key={kind}
            accessibilityRole="button"
            accessibilityState={{ selected: draft.kind === kind }}
            accessibilityLabel={`Kind ${kindLabel(kind)}`}
            style={styles.action}
            onPress={() => setDraft((current) => ({ ...current, kind }))}
          >
            <Text style={draft.kind === kind ? styles.label : styles.link}>
              {kindLabel(kind)}
            </Text>
          </Pressable>
        ))}
      </View>
      <TextInput
        accessibilityLabel="Plan entry name"
        placeholder="Name"
        value={draft.name}
        style={styles.input}
        onChangeText={(name) => setDraft((current) => ({ ...current, name }))}
      />
      <TextInput
        accessibilityLabel="Plan entry amount in naira"
        keyboardType="decimal-pad"
        placeholder="Amount (₦)"
        value={draft.naira}
        style={styles.input}
        onChangeText={(naira) => setDraft((current) => ({ ...current, naira }))}
      />
      <TextInput
        accessibilityLabel="Plan entry date"
        placeholder="YYYY-MM-DD"
        value={draft.date}
        style={styles.input}
        onChangeText={(date) => setDraft((current) => ({ ...current, date }))}
      />
      <View style={styles.row}>
        {CADENCES.map((cadence) => (
          <Pressable
            key={cadence}
            accessibilityRole="button"
            accessibilityState={{ selected: draft.cadence === cadence }}
            accessibilityLabel={`Cadence ${cadenceLabel(cadence)}`}
            style={styles.action}
            onPress={() => setDraft((current) => ({ ...current, cadence }))}
          >
            <Text
              style={draft.cadence === cadence ? styles.label : styles.link}
            >
              {cadenceLabel(cadence)}
            </Text>
          </Pressable>
        ))}
      </View>
      {formError || error ? (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={styles.error}
        >
          {formError || error}
        </Text>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: saving }}
        style={styles.action}
        onPress={() => {
          if (!saving) void submit();
        }}
      >
        <Text style={styles.link}>
          {editingId ? 'Save plan entry' : 'Add to saved plan'}
        </Text>
      </Pressable>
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
  error: { color: '#ad1c1c' },
  entry: { borderTopWidth: 1, borderColor: '#dbe3f2', gap: 8, paddingTop: 8 },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  action: { paddingHorizontal: 8, minHeight: 44, justifyContent: 'center' },
  link: { color: '#164fa2', fontWeight: '700' },
});
