import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { StableTextInput } from './stable-text-input';
import type {
  PlanCadence,
  PlanEntry,
  PlanEntryKind,
  PlanForecast,
  PlanGapChange,
  PlanMatchSuggestion,
  PlanOccurrence,
  PlanPaymentMatch,
} from '../contracts/generated/types.gen';
import {
  dateInputToIso,
  formatKoboAsNaira,
  formatTransactionDate,
  koboToNairaInput,
  nairaInputToKobo,
} from '../lib/transactions';
import { HowThisWorks } from './how-this-works';
import { DateEntry } from './date-entry';
import { AMOUNT_KEYBOARD_ACCESSORY_ID } from './keyboard-done';
import { LineIcon, cadenceIcon, kindIcon } from './line-icon';
import { steadTheme } from '../theme';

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
  matches = [],
  matchSuggestions = [],
  gapChange = null,
  paused,
  saving,
  error,
  onCreate,
  onUpdate,
  onDelete,
  onConfirmMatch,
  onSkipMatch,
  onUnmatch,
}: {
  entries: PlanEntry[];
  occurrences?: PlanOccurrence[];
  forecast?: PlanForecast | null;
  matches?: PlanPaymentMatch[];
  matchSuggestions?: PlanMatchSuggestion[];
  gapChange?: PlanGapChange | null;
  paused: boolean;
  saving: boolean;
  error?: string;
  onConfirmMatch?: (input: {
    transactionId: string;
    planEntryId: string;
    occurrenceOn: string;
  }) => Promise<void> | void;
  onSkipMatch?: (input: {
    transactionId: string;
    planEntryId: string;
    occurrenceOn: string;
  }) => Promise<void> | void;
  onUnmatch?: (id: string) => Promise<void> | void;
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
      return { error: 'Choose a valid date.' };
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
        title: 'Plan check paused',
        detail: 'Confirm balances to see if this plan holds.',
      }
    : forecast?.firstGap
      ? {
          tone: 'short' as const,
          title: `${formatKoboAsNaira(forecast.firstGap.amountKobo)} short`,
          detail: `Short on ${formatTransactionDate(forecast.firstGap.date)}.`,
        }
      : forecast
        ? {
            tone: 'ok' as const,
            title: 'This plan holds',
            detail: `Lowest balance before payday: ${formatKoboAsNaira(forecast.lowestKobo)}.`,
          }
        : null;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.heading}>
          Coming up
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add plan entry"
          style={styles.addPill}
          onPress={openCreate}
        >
          <LineIcon
            name="plus"
            size={18}
            color={steadTheme.white}
            strokeWidth={2.4}
          />
          <Text style={styles.addPillText}>Add</Text>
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
          {gapChange ? (
            <Text style={styles.summaryDetail}>{gapChange.explanation}</Text>
          ) : null}
        </View>
      ) : gapChange ? (
        <Text style={styles.summaryDetail}>{gapChange.explanation}</Text>
      ) : null}
      {occurrences
        .filter((row) => row.overdue)
        .map((row) => (
          <Text key={row.entryId + ':' + row.occurrenceOn} style={styles.error}>
            {row.name} · {formatKoboAsNaira(row.amountKobo)} due{' '}
            {formatTransactionDate(row.occurrenceOn)} is still reserved.
          </Text>
        ))}
      {matchSuggestions.length ? (
        <View style={styles.matchBlock}>
          <Text style={styles.heading}>Possible payment matches</Text>
          {matchSuggestions.map((suggestion) => (
            <View
              key={`${suggestion.transactionId}:${suggestion.planEntryId}:${suggestion.occurrenceOn}`}
              style={styles.matchRow}
            >
              <Text style={styles.summaryDetail}>
                {suggestion.name} · {formatKoboAsNaira(suggestion.amountKobo)}{' '}
                on {formatTransactionDate(suggestion.date)} · due{' '}
                {formatTransactionDate(suggestion.occurrenceOn)}
              </Text>
              <View style={styles.matchActions}>
                <Pressable
                  accessibilityRole="button"
                  disabled={saving}
                  accessibilityLabel={`Match ${suggestion.name}`}
                  onPress={() =>
                    onConfirmMatch?.({
                      transactionId: suggestion.transactionId,
                      planEntryId: suggestion.planEntryId,
                      occurrenceOn: suggestion.occurrenceOn,
                    })
                  }
                >
                  <Text style={styles.matchAction}>Match</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={saving}
                  accessibilityLabel={`Keep ${suggestion.name} separate`}
                  onPress={() =>
                    onSkipMatch?.({
                      transactionId: suggestion.transactionId,
                      planEntryId: suggestion.planEntryId,
                      occurrenceOn: suggestion.occurrenceOn,
                    })
                  }
                >
                  <Text style={styles.summaryDetail}>Keep separate</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      ) : null}
      {matches.length ? (
        <View style={styles.matchBlock}>
          <Text style={styles.heading}>Matched payments</Text>
          {matches.map((match) => {
            const entry = entries.find((item) => item.id === match.planEntryId);
            return (
              <View key={match.id} style={styles.matchRow}>
                <Text style={styles.summaryDetail}>
                  {entry?.name ?? 'Plan entry'} matched once
                </Text>
                <Pressable
                  accessibilityRole="button"
                  disabled={saving}
                  accessibilityLabel={`Unmatch ${entry?.name ?? 'plan entry'}`}
                  onPress={() => onUnmatch?.(match.id)}
                >
                  <Text style={styles.summaryDetail}>Unmatch</Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : null}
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
                  <LineIcon
                    name={kindIcon(kind)}
                    size={17}
                    color={selected ? steadTheme.white : steadTheme.navy}
                    strokeWidth={2}
                  />
                  <Text
                    style={[styles.pillText, selected && styles.pillTextActive]}
                  >
                    {kindLabel(kind)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.field}>
            <LineIcon
              name={kindIcon(draft.kind)}
              size={19}
              color={steadTheme.blue}
              strokeWidth={1.8}
            />
            <StableTextInput
              testID="plan-name"
              accessibilityLabel="Plan entry name"
              placeholder="Name"
              placeholderTextColor={steadTheme.note}
              value={draft.name}
              style={styles.input}
              onChangeText={(name) =>
                setDraft((current) => ({ ...current, name }))
              }
            />
          </View>
          <View style={styles.field}>
            <Text style={styles.nairaMark}>₦</Text>
            <StableTextInput
              testID="plan-amount"
              accessibilityLabel="Plan entry amount in naira"
              keyboardType="decimal-pad"
              inputAccessoryViewID={AMOUNT_KEYBOARD_ACCESSORY_ID}
              placeholder="Amount (₦)"
              placeholderTextColor={steadTheme.note}
              value={draft.naira}
              style={styles.input}
              onChangeText={(naira) =>
                setDraft((current) => ({ ...current, naira }))
              }
            />
          </View>
          <DateEntry
            label="Plan entry date"
            value={draft.date}
            onChange={(date) => setDraft((current) => ({ ...current, date }))}
          />
          <View style={styles.cadenceRow}>
            {CADENCES.map((cadence) => {
              const selected = draft.cadence === cadence;
              return (
                <Pressable
                  key={cadence}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`Cadence ${cadenceLabel(cadence)}`}
                  style={[
                    styles.pill,
                    styles.cadencePill,
                    selected && styles.pillActive,
                  ]}
                  onPress={() =>
                    setDraft((current) => ({ ...current, cadence }))
                  }
                >
                  <LineIcon
                    name={cadenceIcon(cadence)}
                    size={17}
                    color={selected ? steadTheme.white : steadTheme.navy}
                    strokeWidth={2}
                  />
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
              testID="plan-save"
              accessibilityLabel={editingId ? 'Save' : 'Save entry'}
              style={[styles.primaryButton, saving && styles.disabled]}
              onPress={() => {
                if (!saving) void submit();
              }}
            >
              <LineIcon
                name="save"
                size={18}
                color={steadTheme.white}
                strokeWidth={2.4}
              />
              <Text style={styles.primaryButtonText}>
                {editingId ? 'Save' : 'Save entry'}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : entries.length === 0 ? (
        <Text style={styles.empty}>No income or bills saved yet.</Text>
      ) : (
        [...entries]
          .sort((left, right) => {
            const leftDate = nextDateFor.get(left.id) ?? left.dueOn;
            const rightDate = nextDateFor.get(right.id) ?? right.dueOn;
            return leftDate.localeCompare(rightDate);
          })
          .map((entry) => {
            const next = nextDateFor.get(entry.id) ?? entry.dueOn;
            return (
              <Pressable
                key={entry.id}
                accessibilityRole="button"
                accessibilityLabel={`${entry.name}, ${signedAmount(entry)}`}
                style={styles.row}
                onPress={() => openEdit(entry)}
              >
                <View style={styles.tile}>
                  <Text style={styles.tileDay}>{next.slice(8, 10)}</Text>
                  <Text style={styles.tileMonth}>
                    {new Date(`${next}T00:00:00.000Z`).toLocaleDateString(
                      'en-GB',
                      { month: 'short', timeZone: 'UTC' },
                    )}
                  </Text>
                </View>
                <View style={styles.rowMain}>
                  <Text style={styles.rowName}>{entry.name}</Text>
                  <Text style={styles.rowMeta}>
                    {kindLabel(entry.kind)} · {cadenceLabel(entry.cadence)}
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
    backgroundColor: steadTheme.surface,
    borderWidth: 1,
    borderColor: steadTheme.line,
    borderRadius: 22,
    padding: 16,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  heading: { fontWeight: '800', fontSize: 18, color: steadTheme.navyDeep },
  addPill: {
    minHeight: 44,
    paddingHorizontal: 16,
    paddingLeft: 14,
    borderRadius: 22,
    backgroundColor: steadTheme.navy,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  addPillText: { color: steadTheme.white, fontWeight: '800' },
  matchBlock: { gap: 8 },
  matchRow: { gap: 6 },
  matchActions: { flexDirection: 'row', gap: 16, alignItems: 'center' },
  matchAction: { color: steadTheme.navyDeep, fontWeight: '800' },
  summary: {
    backgroundColor: steadTheme.navy,
    borderRadius: 16,
    padding: 14,
    gap: 4,
  },
  summaryShort: { backgroundColor: '#8f3b32' },
  summaryPaused: { backgroundColor: '#5c534c' },
  summaryTitle: { fontWeight: '800', color: steadTheme.white, fontSize: 18 },
  summaryDetail: { color: steadTheme.heroMuted, lineHeight: 20 },
  empty: { color: steadTheme.muted },
  row: {
    minHeight: 64,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderColor: steadTheme.line,
    flexDirection: 'row',
    alignItems: 'center',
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
  rowMain: { flex: 1, gap: 2 },
  rowName: { fontWeight: '800', color: steadTheme.navyDeep, fontSize: 16 },
  rowMeta: { color: steadTheme.muted, lineHeight: 18 },
  rowSide: { alignItems: 'flex-end', gap: 2 },
  rowAmount: { fontWeight: '800', fontSize: 16 },
  rowDate: { color: steadTheme.muted, fontSize: 13 },
  income: { color: steadTheme.good },
  cost: { color: steadTheme.navyDeep },
  form: {
    gap: 10,
    padding: 12,
    borderRadius: 20,
    backgroundColor: '#f4f1ea',
  },
  formTitle: { fontWeight: '800', color: steadTheme.navyDeep, fontSize: 16 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cadenceRow: { flexDirection: 'row', gap: 8 },
  cadencePill: { flex: 1, justifyContent: 'center', paddingHorizontal: 6 },
  pill: {
    minHeight: 44,
    paddingHorizontal: 11,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#e1ddd2',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: steadTheme.surface,
  },
  pillActive: {
    backgroundColor: steadTheme.navy,
    borderColor: steadTheme.navy,
  },
  field: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: '#d9d4c8',
    borderRadius: 14,
    paddingHorizontal: 14,
    backgroundColor: steadTheme.white,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  nairaMark: {
    color: steadTheme.blue,
    fontWeight: '700',
    width: 19,
    textAlign: 'center',
  },
  pillText: { color: steadTheme.navyDeep, fontWeight: '700' },
  pillTextActive: { color: steadTheme.white },
  input: {
    flex: 1,
    minHeight: 44,
    paddingVertical: 8,
    color: steadTheme.ink,
    fontSize: 16,
  },
  error: { color: steadTheme.danger },
  formActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 8,
  },
  primaryButton: {
    minHeight: 46,
    paddingHorizontal: 18,
    borderRadius: 23,
    backgroundColor: steadTheme.navy,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  primaryButtonText: { color: steadTheme.white, fontWeight: '800' },
  secondaryButton: {
    minHeight: 44,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  secondaryButtonText: { color: steadTheme.blue, fontWeight: '700' },
  deleteText: { color: steadTheme.danger, fontWeight: '700' },
  disabled: { opacity: 0.6 },
});
