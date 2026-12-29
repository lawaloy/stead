import React, { useCallback, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StableTextInput } from '../../src/components/stable-text-input';
import {
  applyPlanRecovery,
  getDashboardStability,
  getPlan,
  previewPlanRecovery,
} from '../../src/lib/api';
import { useAuth } from '../../src/lib/auth-state';
import { sessionQueryKeys } from '../../src/lib/session-query-cache';
import { ScreenShell } from '../../src/components/screen-shell';
import { AMOUNT_KEYBOARD_ACCESSORY_ID } from '../../src/components/keyboard-done';
import { planningIssues } from '../../src/lib/planning';
import {
  formatKoboAsNaira,
  formatTransactionDate,
  nairaInputToKobo,
} from '../../src/lib/transactions';
import {
  LoadingFeedback,
  RetryFeedback,
} from '../../src/components/async-feedback';
import { steadTheme } from '../../src/theme';
import type { PlanRecoveryPreviewRequest } from '../../src/contracts/generated/types.gen';

const scenarios: {
  kind: PlanRecoveryPreviewRequest['kind'];
  label: string;
}[] = [
  { kind: 'existing_shortfall', label: 'Cash is already short' },
  { kind: 'missed_income', label: 'A paycheck was missed' },
  { kind: 'reduced_income', label: 'A paycheck was reduced' },
];

export default function RecoverScreen() {
  const { token } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [kind, setKind] =
    useState<PlanRecoveryPreviewRequest['kind']>('existing_shortfall');
  const [incomeId, setIncomeId] = useState<string>();
  const [reducedNaira, setReducedNaira] = useState('');
  const [purchaseNaira, setPurchaseNaira] = useState('');
  const query = useQuery({
    queryKey: sessionQueryKeys.dashboard(token),
    queryFn: getDashboardStability,
    enabled: Boolean(token),
    retry: 1,
  });
  const planQuery = useQuery({
    queryKey: sessionQueryKeys.plan(token),
    queryFn: getPlan,
    enabled: Boolean(token),
    retry: 1,
  });
  const incomeEntries = useMemo(
    () =>
      (planQuery.data?.entries ?? []).filter(
        (entry) => entry.kind === 'income',
      ),
    [planQuery.data?.entries],
  );
  const preview = useMutation({
    mutationFn: previewPlanRecovery,
  });
  const apply = useMutation({
    mutationFn: applyPlanRecovery,
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: sessionQueryKeys.plan(token),
      });
      await queryClient.invalidateQueries({
        queryKey: sessionQueryKeys.dashboard(token),
      });
    },
  });
  const { refetch } = query;
  const { refetch: refetchPlan } = planQuery;

  useFocusEffect(
    useCallback(() => {
      if (!token) return;
      void refetch({ cancelRefetch: false });
      void refetchPlan({ cancelRefetch: false });
    }, [refetch, refetchPlan, token]),
  );

  if (query.isLoading || planQuery.isLoading) {
    return (
      <ScreenShell title="Recover the plan" scroll={false} canvas="paper">
        <LoadingFeedback message="Loading your saved plan..." />
      </ScreenShell>
    );
  }

  if (!query.data?.ok || !planQuery.data) {
    return (
      <ScreenShell title="Recover the plan" scroll={false} canvas="paper">
        <RetryFeedback
          message="Could not load recovery options. Check your connection and retry."
          onRetry={() => {
            void query.refetch();
            void planQuery.refetch();
          }}
          retrying={query.isRefetching || planQuery.isRefetching}
        />
      </ScreenShell>
    );
  }

  const issues = planningIssues(
    query.data.balanceIssues,
    query.data.checkedThrough,
  );
  const paused =
    issues.length > 0 ||
    Boolean(planQuery.data.forecastPaused) ||
    query.isRefetchError;

  const runPreview = () => {
    const purchaseKobo = purchaseNaira.trim()
      ? nairaInputToKobo(purchaseNaira)
      : 0;
    const amountKobo = reducedNaira.trim()
      ? nairaInputToKobo(reducedNaira)
      : undefined;
    preview.mutate({
      kind,
      planEntryId: kind === 'existing_shortfall' ? undefined : incomeId,
      amountKobo:
        kind === 'reduced_income' ? (amountKobo ?? undefined) : undefined,
      purchaseKobo: purchaseKobo ?? 0,
    });
  };

  return (
    <ScreenShell title="Recover the plan" scroll={false} canvas="paper">
      <ScrollView
        testID="recover-refresh"
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        <Text style={styles.lead}>
          Model a missed or reduced paycheck, see when cash runs short, then
          preview or apply a change to the saved plan.
        </Text>
        {paused ? (
          <View style={styles.paused}>
            <Text accessibilityRole="alert" style={styles.pausedTitle}>
              Check balances before recovering the plan.
            </Text>
            {issues.map((issue) => (
              <Text key={issue} style={styles.issue}>
                {issue}
              </Text>
            ))}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Check balances"
              style={styles.primaryButton}
              onPress={() => router.push('/(app)/balances')}
            >
              <Text style={styles.primaryButtonText}>Check balances</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View style={styles.pills}>
              {scenarios.map((scenario) => {
                const selected = kind === scenario.kind;
                return (
                  <Pressable
                    key={scenario.kind}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={scenario.label}
                    style={[styles.pill, selected && styles.pillActive]}
                    onPress={() => setKind(scenario.kind)}
                  >
                    <Text
                      style={[
                        styles.pillText,
                        selected && styles.pillTextActive,
                      ]}
                    >
                      {scenario.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {kind !== 'existing_shortfall' ? (
              <View style={styles.block}>
                <Text style={styles.label}>Income that changed</Text>
                {incomeEntries.length ? (
                  incomeEntries.map((entry) => (
                    <Pressable
                      key={entry.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: incomeId === entry.id }}
                      accessibilityLabel={`Income ${entry.name}`}
                      style={[
                        styles.choice,
                        incomeId === entry.id && styles.choiceActive,
                      ]}
                      onPress={() => setIncomeId(entry.id)}
                    >
                      <Text style={styles.choiceText}>{entry.name}</Text>
                    </Pressable>
                  ))
                ) : (
                  <Text style={styles.help}>
                    Save expected income on Plan before modeling a missed
                    paycheck.
                  </Text>
                )}
              </View>
            ) : null}
            {kind === 'reduced_income' ? (
              <StableTextInput
                accessibilityLabel="Reduced paycheck in naira"
                keyboardType="decimal-pad"
                inputAccessoryViewID={AMOUNT_KEYBOARD_ACCESSORY_ID}
                placeholder="Reduced amount (₦)"
                placeholderTextColor={steadTheme.note}
                value={reducedNaira}
                onChangeText={setReducedNaira}
                style={styles.input}
              />
            ) : null}
            <StableTextInput
              accessibilityLabel="Optional purchase in naira"
              keyboardType="decimal-pad"
              inputAccessoryViewID={AMOUNT_KEYBOARD_ACCESSORY_ID}
              placeholder="Optional purchase (₦)"
              placeholderTextColor={steadTheme.note}
              value={purchaseNaira}
              onChangeText={setPurchaseNaira}
              style={styles.input}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Preview recovery"
              style={styles.primaryAction}
              onPress={runPreview}
            >
              <Text style={styles.primaryActionText}>Preview recovery</Text>
            </Pressable>
            {preview.error ? (
              <Text accessibilityRole="alert" style={styles.error}>
                Could not model that change. Check the income entry and retry.
              </Text>
            ) : null}
            {preview.data ? (
              <View style={styles.result}>
                <Text style={styles.resultTitle}>
                  {preview.data.gap
                    ? `${formatKoboAsNaira(preview.data.gap.amountKobo)} short on ${formatTransactionDate(preview.data.gap.date)}`
                    : 'This modeled plan still holds'}
                </Text>
                <Text style={styles.help}>
                  Lowest balance:{' '}
                  {formatKoboAsNaira(preview.data.projected.lowestKobo)}.
                  Purchase limit:{' '}
                  {formatKoboAsNaira(preview.data.projected.purchaseLimitKobo)}.
                </Text>
                {preview.data.options.map((option) => (
                  <View key={option.id} style={styles.option}>
                    <Text style={styles.optionTitle}>{option.title}</Text>
                    <Text style={styles.help}>{option.detail}</Text>
                    {option.projectedGap ? (
                      <Text style={styles.help}>
                        After this change:{' '}
                        {formatKoboAsNaira(option.projectedGap.amountKobo)}{' '}
                        short on{' '}
                        {formatTransactionDate(option.projectedGap.date)}.
                      </Text>
                    ) : (
                      <Text style={styles.help}>
                        After this change the modeled gap closes.
                      </Text>
                    )}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Apply ${option.title}`}
                      style={styles.secondaryAction}
                      onPress={() =>
                        apply.mutate({
                          optionId: option.id,
                          kind,
                          planEntryId:
                            kind === 'existing_shortfall'
                              ? undefined
                              : incomeId,
                          amountKobo:
                            kind === 'reduced_income'
                              ? (nairaInputToKobo(reducedNaira) ?? undefined)
                              : undefined,
                          purchaseKobo: purchaseNaira.trim()
                            ? (nairaInputToKobo(purchaseNaira) ?? 0)
                            : 0,
                        })
                      }
                    >
                      <Text style={styles.secondaryActionText}>
                        {option.kind === 'purchase_limit'
                          ? 'Keep as preview'
                          : 'Apply to saved plan'}
                      </Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : null}
            {apply.data ? (
              <Text accessibilityLiveRegion="polite" style={styles.saved}>
                Recovery choice saved. The plan forecast has been refreshed.
              </Text>
            ) : null}
          </>
        )}
      </ScrollView>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12, paddingBottom: 28 },
  lead: { color: steadTheme.ink, fontSize: 16, lineHeight: 24 },
  paused: {
    backgroundColor: steadTheme.navy,
    borderRadius: 22,
    padding: 18,
    gap: 8,
  },
  pausedTitle: { color: steadTheme.white, fontWeight: '800', fontSize: 18 },
  issue: { color: '#f0d2a2', fontWeight: '700' },
  primaryButton: {
    minHeight: 44,
    alignSelf: 'flex-start',
    paddingHorizontal: 16,
    borderRadius: 22,
    backgroundColor: steadTheme.white,
    justifyContent: 'center',
  },
  primaryButtonText: { color: steadTheme.ink, fontWeight: '800' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    minHeight: 40,
    borderRadius: 20,
    paddingHorizontal: 12,
    justifyContent: 'center',
    backgroundColor: steadTheme.mist,
  },
  pillActive: { backgroundColor: steadTheme.navy },
  pillText: { color: steadTheme.navy, fontWeight: '700' },
  pillTextActive: { color: steadTheme.white },
  block: { gap: 8 },
  label: { color: steadTheme.ink, fontWeight: '800' },
  choice: {
    minHeight: 44,
    borderRadius: 14,
    paddingHorizontal: 12,
    justifyContent: 'center',
    backgroundColor: steadTheme.surface,
    borderWidth: 1,
    borderColor: steadTheme.line,
  },
  choiceActive: {
    borderColor: steadTheme.blue,
    backgroundColor: steadTheme.mist,
  },
  choiceText: { color: steadTheme.ink, fontWeight: '700' },
  help: { color: steadTheme.muted, lineHeight: 20 },
  input: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: steadTheme.line,
    paddingHorizontal: 12,
    color: steadTheme.ink,
    backgroundColor: steadTheme.surface,
  },
  primaryAction: {
    minHeight: 52,
    borderRadius: 26,
    backgroundColor: steadTheme.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryActionText: {
    color: steadTheme.white,
    fontWeight: '800',
    fontSize: 16,
  },
  error: { color: steadTheme.danger, fontWeight: '700' },
  result: { gap: 10 },
  resultTitle: { color: steadTheme.ink, fontWeight: '800', fontSize: 18 },
  option: {
    backgroundColor: steadTheme.surface,
    borderRadius: 16,
    padding: 14,
    gap: 6,
    borderWidth: 1,
    borderColor: steadTheme.line,
  },
  optionTitle: { color: steadTheme.ink, fontWeight: '800' },
  secondaryAction: {
    minHeight: 44,
    borderRadius: 14,
    backgroundColor: steadTheme.mist,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryActionText: { color: steadTheme.ink, fontWeight: '800' },
  saved: { color: steadTheme.good, fontWeight: '700' },
});
