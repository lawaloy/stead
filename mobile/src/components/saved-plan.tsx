import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type {
  PlanCadence,
  PlanEntry,
  PlanEntryKind,
  PlanForecast,
  PlanOccurrence,
} from '../contracts/generated/types.gen';
import {
  dateInputToIso,
  formatKoboAsNaira,
  formatTransactionDate,
  koboToNairaInput,
  nairaInputToKobo,
} from '../lib/transactions';
import { HowThisWorks } from './how-this-works';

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

const signedAmount = (entry: PlanEntry) =>
  `${entry.kind === 'income' ? '+' : '-'}${formatKoboAsNaira(entry.amountKobo)}`;

export function SavedPlan({
  entries,
  occurrences = [],
  forecast,
  paused,
  saving,
  error,
  onCreate,
  onUpdate,
  onDelete,
}: {
  entries: PlanEntry[];
  occurrences?: PlanOccurrence[];
  forecast?: PlanForecast | null;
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
  const [formOpen, setFormOpen] = useState(false);
  const [formError, setFormError] = useState<string>();

  const nextDateFor = useMemo(() => {
    const next = new Map<string, string>();
    for (const occurrence of occurrences) {
      const current = next.get(occurrence.entryId);
      if (!current || occurrence.date < current) {
        next.set(occurrence.entryId, occurrence.date);
      }
    }
    return next;
  }, [occurrences]);

  const closeForm = () => {
    setFormOpen(false);
    setEditingId(null);
    setDraft(emptyDraft());
    setFormError(undefined);
  };

  const openCreate = () => {
    setEditingId(null);
    setDraft(emptyDraft());
    setFormError(undefined);
    setFormOpen(true);
  };

  const openEdit = (entry: PlanEntry) => {
    setEditingId(entry.id);
    setDraft({
      kind: entry.kind,
      name: entry.name,
      naira: koboToNairaInput(entry.amountKobo),
      date: entry.dueOn,
      cadence: entry.cadence,
    });
    setFormError(undefined);
    setFormOpen(true);
  };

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
    try {
      if (editingId) await onUpdate(editingId, parsed);
      else await onCreate(parsed);
      closeForm();
    } catch {
      // Keep the editor open so the customer can retry.
    }
  };

  const summary = paused
    ? {
        tone: 'paused' as const,
        title: 'Forecast paused',
        detail: 'Check balances to see if this plan holds.',
      }
    : forecast?.firstGap
      ? {
          tone: 'short' as const,
          title: `${formatKoboAsNaira(forecast.firstGap.amountKobo)} short`,
          detail: `First gap on ${formatTransactionDate(forecast.firstGap.date)}.`,
        }
      : forecast
        ? {
            tone: 'ok' as const,
            title: 'This plan holds',
            detail: `Smallest buffer: ${formatKoboAsNaira(forecast.lowestKobo)}.`,
          }
        : null;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.heading}>
          Saved plan
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add plan entry"
          style={styles.addPill}
          onPress={openCreate}
        >
          <Text style={styles.addPillText}>+ Add</Text>
        </Pressable>
      </View>
      {summary ? (
        <View
          style={[
            styles.summary,
            summary.tone === 'short' && styles.summaryShort,
            summary.tone === 'paused' && styles.summaryPaused,
          ]}
        >
          <Text accessibilityLiveRegion="polite" style={styles.summaryTitle}>
            {summary.title}
          </Text>
          <Text style={styles.summaryDetail}>{summary.detail}</Text>
        </View>
      ) : null}
      {entries.length === 0 ? (
        <Text style={styles.empty}>No saved income or bills yet.</Text>
      ) : (
        entries.map((entry) => {
          const next = nextDateFor.get(entry.id) ?? entry.dueOn;
          return (
            <Pressable
              key={entry.id}
              accessibilityRole="button"
              accessibilityLabel={`${entry.name}, ${signedAmount(entry)}`}
              style={styles.row}
              onPress={() => openEdit(entry)}
            >
              <View style={styles.rowMain}>
                <Text style={styles.rowName}>{entry.name}</Text>
                <Text style={styles.rowMeta}>
                  {kindLabel(entry.kind)} · {cadenceLabel(entry.cadence)} · Next{' '}
                  {formatTransactionDate(next)}
                </Text>
              </View>
              <Text
                style={[
                  styles.rowAmount,
                  entry.kind === 'income' ? styles.income : styles.cost,
                ]}
              >
                {signedAmount(entry)}
              </Text>
            </Pressable>
          );
        })
      )}
      {formOpen ? (
        <View style={styles.form}>
          <Text style={styles.formTitle}>
            {editingId ? 'Edit entry' : 'New entry'}
          </Text>
          <View style={styles.pills}>
            {KINDS.map((kind) => {
              const selected = draft.kind === kind;
              return (
                <Pressable
                  key={kind}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`Kind ${kindLabel(kind)}`}
                  style={[styles.pill, selected && styles.pillActive]}
                  onPress={() => setDraft((current) => ({ ...current, kind }))}
                >
                  <Text
                    style={[styles.pillText, selected && styles.pillTextActive]}
                  >
                    {kindLabel(kind)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <TextInput
            accessibilityLabel="Plan entry name"
            placeholder="Name"
            value={draft.name}
            style={styles.input}
            onChangeText={(name) =>
              setDraft((current) => ({ ...current, name }))
            }
          />
          <TextInput
            accessibilityLabel="Plan entry amount in naira"
            keyboardType="decimal-pad"
            placeholder="Amount (₦)"
            value={draft.naira}
            style={styles.input}
            onChangeText={(naira) =>
              setDraft((current) => ({ ...current, naira }))
            }
          />
          <TextInput
            accessibilityLabel="Plan entry date"
            placeholder="YYYY-MM-DD"
            value={draft.date}
            style={styles.input}
            onChangeText={(date) =>
              setDraft((current) => ({ ...current, date }))
            }
          />
          <View style={styles.pills}>
            {CADENCES.map((cadence) => {
              const selected = draft.cadence === cadence;
              return (
                <Pressable
                  key={cadence}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`Cadence ${cadenceLabel(cadence)}`}
                  style={[styles.pill, selected && styles.pillActive]}
                  onPress={() =>
                    setDraft((current) => ({ ...current, cadence }))
                  }
                >
                  <Text
                    style={[styles.pillText, selected && styles.pillTextActive]}
                  >
                    {cadenceLabel(cadence)}
                  </Text>
                </Pressable>
              );
            })}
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
          <View style={styles.formActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel"
              style={styles.secondaryButton}
              onPress={closeForm}
            >
              <Text style={styles.secondaryButtonText}>Cancel</Text>
            </Pressable>
            {editingId ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Delete ${draft.name || 'entry'}`}
                style={styles.secondaryButton}
                onPress={() => {
                  void onDelete(editingId);
                  closeForm();
                }}
              >
                <Text style={styles.deleteText}>Delete</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: saving }}
              accessibilityLabel={editingId ? 'Save' : 'Save entry'}
              style={[styles.primaryButton, saving && styles.disabled]}
              onPress={() => {
                if (!saving) void submit();
              }}
            >
              <Text style={styles.primaryButtonText}>
                {editingId ? 'Save' : 'Save entry'}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      {!formOpen && error ? (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={styles.error}
        >
          {error}
        </Text>
      ) : null}
      <HowThisWorks />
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
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  heading: { fontWeight: '800', fontSize: 18, color: '#0f1c2f' },
  addPill: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: '#164fa2',
    justifyContent: 'center',
  },
  addPillText: { color: '#fff', fontWeight: '700' },
  summary: {
    backgroundColor: '#e7f6ef',
    borderRadius: 12,
    padding: 12,
    gap: 2,
  },
  summaryShort: { backgroundColor: '#fff1db' },
  summaryPaused: { backgroundColor: '#f4f6fa' },
  summaryTitle: { fontWeight: '800', color: '#0f1c2f', fontSize: 16 },
  summaryDetail: { color: '#465874', lineHeight: 20 },
  empty: { color: '#465874' },
  row: {
    minHeight: 52,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderColor: '#e6edf7',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowMain: { flex: 1, gap: 2 },
  rowName: { fontWeight: '700', color: '#0f1c2f', fontSize: 16 },
  rowMeta: { color: '#465874', lineHeight: 18 },
  rowAmount: { fontWeight: '800', fontSize: 16 },
  income: { color: '#0a7d29' },
  cost: { color: '#0f1c2f' },
  form: {
    gap: 10,
    paddingTop: 4,
    borderTopWidth: 1,
    borderColor: '#e6edf7',
  },
  formTitle: { fontWeight: '700', color: '#25324a' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#c5d0e0',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  pillActive: { backgroundColor: '#164fa2', borderColor: '#164fa2' },
  pillText: { color: '#25324a', fontWeight: '700' },
  pillTextActive: { color: '#fff' },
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
  formActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 8,
  },
  primaryButton: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: '#164fa2',
    justifyContent: 'center',
  },
  primaryButtonText: { color: '#fff', fontWeight: '700' },
  secondaryButton: {
    minHeight: 44,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  secondaryButtonText: { color: '#164fa2', fontWeight: '700' },
  deleteText: { color: '#ad1c1c', fontWeight: '700' },
  disabled: { opacity: 0.6 },
});
