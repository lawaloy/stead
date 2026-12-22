import React, { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { getDashboardStability, getPlan } from '../../src/lib/api';
import { useAuth } from '../../src/lib/auth-state';
import { sessionQueryKeys } from '../../src/lib/session-query-cache';
import { ScreenShell } from '../../src/components/screen-shell';
import { CashFlowPreview } from '../../src/components/cash-flow-preview';
import { occurrenceToPreviewEntry } from '../../src/lib/cash-flow-preview';
import { planningIssues } from '../../src/lib/planning';
import { isoToDateInput } from '../../src/lib/transactions';
import {
  LoadingFeedback,
  RetryFeedback,
} from '../../src/components/async-feedback';

export default function WhatIfScreen() {
  const { token } = useAuth();
  const router = useRouter();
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
      <ScreenShell title="Try a change" scroll={false}>
        <LoadingFeedback message="Loading stability metrics..." />
      </ScreenShell>
    );
  }

  if (!query.data) {
    return (
      <ScreenShell title="Try a change" scroll={false}>
        <RetryFeedback
          message="Could not load dashboard. Check your connection and retry."
          onRetry={query.refetch}
          retrying={query.isRefetching}
        />
      </ScreenShell>
    );
  }

  if (!query.data.ok) {
    return (
      <ScreenShell title="Try a change" scroll={false}>
        <Text>{query.data.message || 'No active goal found.'}</Text>
      </ScreenShell>
    );
  }

  const issues = planningIssues(
    query.data.balanceIssues,
    query.data.checkedThrough,
  );
  const fresh = !query.isRefetchError && query.fetchStatus === 'idle';
  const canPreview = fresh && !issues.length;

  return (
    <ScreenShell title="Try a change" scroll={false}>
      <ScrollView
        testID="what-if-refresh"
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        {!canPreview ? (
          <View style={styles.paused}>
            <Text accessibilityRole="alert">
              Check balances before trying a change.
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
          <CashFlowPreview
            key={`${query.data.goal.id}-${query.dataUpdatedAt}-${planQuery.dataUpdatedAt}`}
            snapshot={query.data}
            today={isoToDateInput(new Date(query.dataUpdatedAt).toISOString())}
            initialEntries={(planQuery.data?.occurrences ?? []).map(
              occurrenceToPreviewEntry,
            )}
          />
        )}
      </ScrollView>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12, paddingBottom: 24 },
  paused: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#dbe3f2',
    borderRadius: 12,
    padding: 14,
    gap: 8,
  },
  issue: { color: '#895000', fontWeight: '700' },
  primaryButton: {
    minHeight: 44,
    alignSelf: 'flex-start',
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: '#164fa2',
    justifyContent: 'center',
  },
  primaryButtonText: { color: '#fff', fontWeight: '700' },
});
