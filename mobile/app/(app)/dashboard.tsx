import React, { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { getDashboardStability, getPlan } from '../../src/lib/api';
import { useAuth } from '../../src/lib/auth-state';
import { sessionQueryKeys } from '../../src/lib/session-query-cache';
import { ScreenShell } from '../../src/components/screen-shell';
import { planningIssues, statusCopy } from '../../src/lib/planning';
import {
  formatKoboAsNaira,
  formatTransactionDate,
} from '../../src/lib/transactions';
import {
  LoadingFeedback,
  RetryFeedback,
} from '../../src/components/async-feedback';

export default function DashboardScreen() {
  const { token } = useAuth();
  const router = useRouter();
  const [detailsOpen, setDetailsOpen] = useState(false);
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
      <ScreenShell title="Your money" scroll={false}>
        <LoadingFeedback message="Loading stability metrics..." />
      </ScreenShell>
    );
  }

  if (!query.data) {
    return (
      <ScreenShell title="Your money" scroll={false}>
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
      <ScreenShell title="Your money" scroll={false}>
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
  const issues = planningIssues(
    query.data.balanceIssues,
    query.data.checkedThrough,
  );
  const fresh = !query.isRefetchError && query.fetchStatus === 'idle';
  const canPreview = fresh && !issues.length;
  const forecast = planQuery.data?.forecast;
  const planPaused =
    !canPreview || Boolean(planQuery.data?.forecastPaused) || !planQuery.data;
  const planLine = planQuery.isError
    ? 'Could not load your plan.'
    : !planQuery.data
      ? 'Loading your plan…'
      : planPaused
        ? 'Plan check paused until balances are confirmed.'
        : forecast?.firstGap
          ? `${formatKoboAsNaira(forecast.firstGap.amountKobo)} short on ${formatTransactionDate(forecast.firstGap.date)}.`
          : planQuery.data.entries.length === 0
            ? 'Add income and bills to see if the month holds.'
            : 'Your plan holds.';

  return (
    <ScreenShell title="Your money" scroll={false}>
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

        <View style={styles.answer}>
          {fresh && issues.length ? (
            <View style={styles.answerBody}>
              <Text accessibilityRole="header" style={styles.answerLabel}>
                You can spend
              </Text>
              <Text>Spending estimate paused</Text>
              {issues.map((issue) => (
                <Text key={issue} style={styles.shortfall}>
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
          ) : canPreview ? (
            <View style={styles.answerBody}>
              <Text accessibilityRole="header" style={styles.answerLabel}>
                You can spend
              </Text>
              <Text style={styles.answerValue}>
                {formatKoboAsNaira(metrics.safeToSpendKobo)}
              </Text>
              <Text style={styles.answerHint}>
                After setting aside {goal.name}. Other bills are on your plan.
              </Text>
              {metrics.cashShortfallKobo > 0 ? (
                <Text style={styles.shortfall}>
                  You need {formatKoboAsNaira(metrics.cashShortfallKobo)} more
                  to cover the full target.
                </Text>
              ) : null}
            </View>
          ) : (
            <Text accessibilityLiveRegion="polite" style={styles.answerHint}>
              {query.isRefetching
                ? 'Updating spending estimate…'
                : 'Refresh the dashboard to try a plan.'}
            </Text>
          )}
        </View>

        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.cardTitle}>
            {goal.name}
          </Text>
          <Text style={styles.goalMeta}>
            {metrics.readinessPct}% set aside · due{' '}
            {formatTransactionDate(goal.dueDate)}
          </Text>
          <Text style={styles.status}>
            {metrics.goalSavedKobo > 0
              ? statusCopy(metrics.status)
              : 'Nothing set aside yet'}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open your plan"
          style={styles.destination}
          onPress={() => router.push('/(app)/plan')}
        >
          <View style={styles.destinationCopy}>
            <Text style={styles.destinationTitle}>Your plan</Text>
            <Text style={styles.destinationHint}>{planLine}</Text>
          </View>
          <Text style={styles.destinationAction}>Open</Text>
        </Pressable>

        {canPreview ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Try a change"
            style={styles.destination}
            onPress={() => router.push('/(app)/what-if')}
          >
            <View style={styles.destinationCopy}>
              <Text style={styles.destinationTitle}>Try a change</Text>
              <Text style={styles.destinationHint}>
                See a purchase or late payday without changing your plan.
              </Text>
            </View>
            <Text style={styles.destinationAction}>Open</Text>
          </Pressable>
        ) : null}

        {planQuery.isError ? (
          <RetryFeedback
            message="Could not load your saved plan. Check your connection and retry."
            onRetry={planQuery.refetch}
            retrying={planQuery.isRefetching}
          />
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: detailsOpen }}
          accessibilityLabel="See the numbers"
          style={styles.detailsToggle}
          onPress={() => setDetailsOpen((open) => !open)}
        >
          <Text style={styles.detailsToggleText}>See the numbers</Text>
          <Text style={styles.detailsChevron}>
            {detailsOpen ? 'Hide' : 'Show'}
          </Text>
        </Pressable>
        {detailsOpen ? (
          <View style={styles.card}>
            <Text>Target: {formatKoboAsNaira(goal.amountTotalKobo)}</Text>
            {canPreview ? (
              <>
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
              </>
            ) : null}
            <Text style={styles.metricLabel}>
              {metrics.daysRemaining === 0
                ? 'Amount still to set aside'
                : 'Required Monthly Pace'}
            </Text>
            <Text style={styles.metricValue}>
              {formatKoboAsNaira(metrics.paceRequiredMonthlyKobo)}
            </Text>
            <Text style={styles.metricLabel}>
              Score {metrics.stabilityScore}
            </Text>
            <Text style={styles.metricLabel}>
              Readiness counts goal-linked savings still covered by your tracked
              balance. The spending figure sets aside the full target before
              other bills and excludes future pay.
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12, paddingBottom: 24 },
  answer: {
    backgroundColor: '#edf5ff',
    borderWidth: 1,
    borderColor: '#c1d9f7',
    borderRadius: 16,
    padding: 18,
  },
  answerBody: { gap: 8 },
  answerLabel: { fontWeight: '700', fontSize: 16, color: '#103c78' },
  answerValue: { fontSize: 36, fontWeight: '800', color: '#103c78' },
  answerHint: { color: '#465874', lineHeight: 20 },
  card: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#dbe3f2',
    borderRadius: 12,
    padding: 14,
    gap: 6,
  },
  cardTitle: { fontWeight: '800', fontSize: 20, color: '#0f1c2f' },
  goalMeta: { color: '#465874', lineHeight: 20 },
  status: { fontWeight: '700', color: '#0f1c2f' },
  destination: {
    minHeight: 72,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#dbe3f2',
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  destinationCopy: { flex: 1, gap: 4 },
  destinationTitle: { fontWeight: '800', fontSize: 18, color: '#0f1c2f' },
  destinationHint: { color: '#465874', lineHeight: 20 },
  destinationAction: { color: '#164fa2', fontWeight: '700' },
  shortfall: { color: '#895000', fontWeight: '700' },
  metricLabel: { color: '#465874', lineHeight: 20 },
  metricValue: { fontWeight: '800', fontSize: 22, color: '#0f1c2f' },
  detailsToggle: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  detailsToggleText: { color: '#164fa2', fontWeight: '700' },
  detailsChevron: { color: '#465874', fontWeight: '600' },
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
