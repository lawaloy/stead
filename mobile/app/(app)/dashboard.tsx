import React, { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useFocusEffect } from 'expo-router';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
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
import { CashFlowPreview } from '../../src/components/cash-flow-preview';
import { SavedPlan } from '../../src/components/saved-plan';
import { occurrenceToPreviewEntry } from '../../src/lib/cash-flow-preview';
import {
  formatKoboAsNaira,
  formatTransactionDate,
  isoToDateInput,
} from '../../src/lib/transactions';
import {
  LoadingFeedback,
  RetryFeedback,
} from '../../src/components/async-feedback';

const StatusBadge = ({
  status,
}: {
  status: 'stable' | 'warning' | 'critical';
}) => {
  const color =
    status === 'stable'
      ? '#0a7d29'
      : status === 'warning'
        ? '#895800'
        : '#c02020';
  return (
    <View style={[styles.badge, { borderColor: color }]}>
      <Text style={[styles.badgeText, { color }]}>{status.toUpperCase()}</Text>
    </View>
  );
};

export default function DashboardScreen() {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: sessionQueryKeys.dashboard(token),
    queryFn: getDashboardStability,
    enabled: Boolean(token),
    retry: 1,
    refetchInterval: () => {
      const now = new Date();
      return new Date(now).setUTCHours(24, 0, 0, 0) - now.getTime() + 100;
    },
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

  // This screen stays mounted under the stack. Invalidating it while another
  // route is focused can refresh the cache without the covered screen painting
  // the new metrics, and staleTime then skips a fetch on the way back.
  useFocusEffect(
    useCallback(() => {
      if (!token) return;
      void refetch({ cancelRefetch: false });
      void refetchPlan({ cancelRefetch: false });
    }, [refetch, refetchPlan, token]),
  );

  if (query.isLoading) {
    return (
      <ScreenShell title="Stability Dashboard" scroll={false}>
        <LoadingFeedback message="Loading stability metrics..." />
      </ScreenShell>
    );
  }

  if (!query.data) {
    return (
      <ScreenShell title="Stability Dashboard" scroll={false}>
        <RetryFeedback
          message="Could not load dashboard. Check your connection and retry."
          onRetry={query.refetch}
          retrying={query.isRefetching}
        />
      </ScreenShell>
    );
  }

  if (!query.data?.ok) {
    return (
      <ScreenShell title="Stability Dashboard" scroll={false}>
        {query.isRefetchError ? (
          <RetryFeedback
            message="Could not refresh dashboard. Showing your last saved status."
            onRetry={query.refetch}
            retrying={query.isRefetching}
          />
        ) : null}
        <Text>{query.data.message || 'No active goal found.'}</Text>
      </ScreenShell>
    );
  }

  const { goal, metrics } = query.data;
  const issues =
    query.data.balanceIssues.length ||
    query.data.checkedThrough === new Date().toISOString().slice(0, 10)
      ? query.data.balanceIssues
      : ['Check the closing balances for today before trying a plan.'];
  const fresh = !query.isRefetchError && query.fetchStatus === 'idle';
  const canPreview = fresh && !issues.length;

  return (
    <ScreenShell title="Stability Dashboard" scroll={false}>
      <ScrollView
        testID="dashboard-refresh"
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
        {query.isRefetchError ? (
          <RetryFeedback
            message="Could not refresh dashboard. Showing your last saved metrics."
            onRetry={() => {
              void query.refetch();
              void planQuery.refetch();
            }}
            retrying={query.isRefetching || planQuery.isRefetching}
          />
        ) : null}
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.cardTitle}>
            {goal.name}
          </Text>
          <Text>Target: {formatKoboAsNaira(goal.amountTotalKobo)}</Text>
          <Text>Due: {formatTransactionDate(goal.dueDate)}</Text>
          <View style={styles.metricGrid}>
            <View>
              <Text style={styles.metricLabel}>Readiness</Text>
              <Text style={styles.metricValue}>{metrics.readinessPct}%</Text>
            </View>
            <View>
              <Text style={styles.metricLabel}>Score</Text>
              <Text style={styles.metricValue}>{metrics.stabilityScore}</Text>
            </View>
            <StatusBadge status={metrics.status} />
          </View>
          <Text style={styles.metricLabel}>
            Readiness counts goal-linked savings still covered by your tracked
            balance.
          </Text>
        </View>
        <View style={[styles.card, styles.spending]}>
          <Text accessibilityRole="header" style={styles.cardTitle}>
            Safe To Spend
          </Text>
          {fresh && issues.length ? (
            <View>
              <Text accessibilityRole="alert">Spending estimate paused</Text>
              {issues.map((issue) => (
                <Text key={issue} style={styles.shortfall}>
                  {issue}
                </Text>
              ))}
              <Link style={styles.cardTitle} href="/(app)/balances">
                <Text>Check balances</Text>
              </Link>
            </View>
          ) : canPreview ? (
            <>
              <Text style={styles.spendingValue}>
                {formatKoboAsNaira(metrics.safeToSpendKobo)}
              </Text>
              <Text>
                Tracked balance:{' '}
                {formatKoboAsNaira(metrics.estimatedBalanceKobo)}
              </Text>
              <Text>
                Unassigned after goal savings:{' '}
                {formatKoboAsNaira(query.data.unassignedKobo)}
              </Text>
              <Text>
                Balances checked through {query.data.checkedThrough} (UTC)
              </Text>
              {metrics.cashShortfallKobo > 0 ? (
                <Text style={styles.shortfall}>
                  You need {formatKoboAsNaira(metrics.cashShortfallKobo)} more
                  to cover the full target.
                </Text>
              ) : null}
              <Text style={styles.metricLabel}>
                This estimate sets aside the full target before other bills and
                excludes future pay. Your tracked balance includes account
                openings and recorded activity since then.
              </Text>
            </>
          ) : (
            <Text accessibilityLiveRegion="polite" style={styles.metricLabel}>
              {query.isRefetching
                ? 'Updating spending estimate…'
                : 'Refresh the dashboard to try a plan.'}
            </Text>
          )}
        </View>
        <View style={styles.card}>
          <Text style={styles.metricLabel}>
            {metrics.daysRemaining === 0
              ? 'Amount still to set aside'
              : 'Required Monthly Pace'}
          </Text>
          <Text style={styles.metricValue}>
            {formatKoboAsNaira(metrics.paceRequiredMonthlyKobo)}
          </Text>
          <Text style={styles.metricLabel}>
            Based on the amount still to assign to this goal.
          </Text>
        </View>
        {planQuery.data ? (
          <SavedPlan
            entries={planQuery.data.entries}
            paused={!canPreview || planQuery.data.forecastPaused}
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
              try {
                await createEntry.mutateAsync(input);
              } catch {
                // The mutation error is shown on the saved-plan card.
              }
            }}
            onUpdate={async (id, input) => {
              try {
                await editEntry.mutateAsync({ id, ...input });
              } catch {
                // The mutation error is shown on the saved-plan card.
              }
            }}
            onDelete={async (id) => {
              try {
                await removeEntry.mutateAsync(id);
              } catch {
                // The mutation error is shown on the saved-plan card.
              }
            }}
          />
        ) : planQuery.isError ? (
          <RetryFeedback
            message="Could not load your saved plan. Check your connection and retry."
            onRetry={planQuery.refetch}
            retrying={planQuery.isRefetching}
          />
        ) : (
          <LoadingFeedback message="Loading saved plan..." />
        )}
        {canPreview ? (
          <CashFlowPreview
            key={`${goal.id}-${query.dataUpdatedAt}-${planQuery.dataUpdatedAt}`}
            snapshot={query.data}
            today={isoToDateInput(new Date(query.dataUpdatedAt).toISOString())}
            initialEntries={(planQuery.data?.occurrences ?? []).map(
              occurrenceToPreviewEntry,
            )}
          />
        ) : null}
      </ScrollView>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12, paddingBottom: 24 },
  card: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#dbe3f2',
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  cardTitle: { fontWeight: '800', fontSize: 20, color: '#0f1c2f' },
  metricGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },
  spending: { backgroundColor: '#edf5ff', borderColor: '#c1d9f7' },
  spendingValue: { fontSize: 30, fontWeight: '800', color: '#103c78' },
  shortfall: { color: '#895000', fontWeight: '700' },
  metricLabel: { color: '#465874', lineHeight: 20 },
  metricValue: { fontWeight: '800', fontSize: 22, color: '#0f1c2f' },
  badge: {
    marginTop: 8,
    borderWidth: 1,
    borderRadius: 999,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: { fontWeight: '800' },
});
