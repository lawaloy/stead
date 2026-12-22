import React, { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { RefreshControl, ScrollView, StyleSheet } from 'react-native';
import {
  createPlanEntry,
  deletePlanEntry,
  getDashboardStability,
  getPlan,
  updatePlanEntry,
} from '../../src/lib/api';
import { useAuth } from '../../src/lib/auth-state';
import { sessionQueryKeys } from '../../src/lib/session-query-cache';
import { ScreenShell } from '../../src/components/screen-shell';
import { SavedPlan } from '../../src/components/saved-plan';
import { planningIssues } from '../../src/lib/planning';
import {
  LoadingFeedback,
  RetryFeedback,
} from '../../src/components/async-feedback';

export default function PlanScreen() {
  const { token } = useAuth();
  const queryClient = useQueryClient();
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
  const refreshPlan = () =>
    queryClient.invalidateQueries({ queryKey: sessionQueryKeys.plan(token) });
  const createEntry = useMutation({
    mutationFn: createPlanEntry,
    onSuccess: refreshPlan,
  });
  const editEntry = useMutation({
    mutationFn: ({
      id,
      ...payload
    }: {
      id: string;
      kind: Parameters<typeof updatePlanEntry>[1]['kind'];
      name: string;
      amountKobo: number;
      dueOn: string;
      startsOn: string;
      cadence: Parameters<typeof updatePlanEntry>[1]['cadence'];
    }) => updatePlanEntry(id, payload),
    onSuccess: refreshPlan,
  });
  const removeEntry = useMutation({
    mutationFn: deletePlanEntry,
    onSuccess: refreshPlan,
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

  if (planQuery.isLoading) {
    return (
      <ScreenShell title="Your plan" scroll={false} canvas="paper">
        <LoadingFeedback message="Loading saved plan..." />
      </ScreenShell>
    );
  }

  if (!planQuery.data) {
    return (
      <ScreenShell title="Your plan" scroll={false} canvas="paper">
        <RetryFeedback
          message="Could not load your saved plan. Check your connection and retry."
          onRetry={planQuery.refetch}
          retrying={planQuery.isRefetching}
        />
      </ScreenShell>
    );
  }

  const dashboard = query.data?.ok ? query.data : undefined;
  const issues = dashboard
    ? planningIssues(dashboard.balanceIssues, dashboard.checkedThrough)
    : [];
  const fresh =
    Boolean(dashboard) && !query.isRefetchError && query.fetchStatus === 'idle';
  const paused =
    !fresh || issues.length > 0 || Boolean(planQuery.data.forecastPaused);

  return (
    <ScreenShell title="Your plan" scroll={false} canvas="paper">
      <ScrollView
        testID="plan-refresh"
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching || planQuery.isRefetching}
            onRefresh={() => {
              void query.refetch();
              void planQuery.refetch();
            }}
          />
        }
      >
        {planQuery.isRefetchError ? (
          <RetryFeedback
            message="Could not refresh your plan. Showing your last saved entries."
            onRetry={planQuery.refetch}
            retrying={planQuery.isRefetching}
          />
        ) : null}
        <SavedPlan
          entries={planQuery.data.entries}
          occurrences={planQuery.data.occurrences}
          forecast={planQuery.data.forecast}
          paused={paused}
          saving={
            createEntry.isPending ||
            editEntry.isPending ||
            removeEntry.isPending
          }
          error={
            createEntry.error || editEntry.error || removeEntry.error
              ? 'Could not save the plan. Check the entry and retry.'
              : undefined
          }
          onCreate={async (input) => {
            await createEntry.mutateAsync(input);
          }}
          onUpdate={async (id, input) => {
            await editEntry.mutateAsync({ id, ...input });
          }}
          onDelete={async (id) => {
            await removeEntry.mutateAsync(id);
          }}
        />
      </ScrollView>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12, paddingBottom: 112 },
});
