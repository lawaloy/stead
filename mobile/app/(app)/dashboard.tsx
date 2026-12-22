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
import { BalanceHorizon } from '../../src/components/balance-horizon';
import { nextPayday, planState } from '../../src/lib/project-balances';
import { steadTheme } from '../../src/theme';
import {
  formatKoboAsNaira,
  formatTransactionDate,
} from '../../src/lib/transactions';
import {
  LoadingFeedback,
  RetryFeedback,
} from '../../src/components/async-feedback';

const GoalProgress = ({
  name,
  pct,
  due,
  saved,
}: {
  name: string;
  pct: number;
  due: string;
  saved: boolean;
}) => (
  <View style={styles.progressBlock}>
    <View style={styles.progressHead}>
      <Text accessibilityRole="header" style={styles.goalName}>
        {name}
      </Text>
      <Text style={styles.readinessPct}>{pct}%</Text>
    </View>
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={`${name} progress`}
      accessibilityValue={{ min: 0, max: 100, now: pct }}
      style={styles.track}
    >
      <View
        style={[styles.fill, { width: `${Math.max(0, Math.min(100, pct))}%` }]}
      />
    </View>
    <Text style={styles.goalMeta}>
      {pct}% set aside · due {formatTransactionDate(due)}
    </Text>
    <Text style={styles.status}>
      {saved ? 'Some money is already set aside' : 'Nothing set aside yet'}
    </Text>
  </View>
);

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
      <ScreenShell title="Your money" scroll={false} canvas="paper">
        <LoadingFeedback message="Loading stability metrics..." />
      </ScreenShell>
    );
  }

  if (!query.data) {
    return (
      <ScreenShell title="Your money" scroll={false} canvas="paper">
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
      <ScreenShell title="Your money" scroll={false} canvas="paper">
        {query.isRefetchError ? (
          <RetryFeedback
            message="Could not refresh dashboard. Showing your last saved status."
            onRetry={query.refetch}
            retrying={query.isRefetching}
          />
        ) : null}
        <Text style={styles.missing}>
          {query.data.message || 'No active goal found.'}
        </Text>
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
  const forecastState =
    planPaused || !forecast || !planQuery.data?.entries.length
      ? 'paused'
      : planState(forecast);
  const payday = forecast ? nextPayday(forecast) : undefined;
  const stateLine = planPaused
    ? 'Check balances to see what you can do today.'
    : forecast?.firstGap
      ? `Short by ${formatKoboAsNaira(forecast.firstGap.amountKobo)} on ${formatTransactionDate(forecast.firstGap.date)}.`
      : payday
        ? `Steady through payday on ${formatTransactionDate(payday)}.`
        : 'Add income to see the next payday.';
  const upcoming = [...(planQuery.data?.occurrences ?? [])]
    .sort((left, right) => left.date.localeCompare(right.date))
    .slice(0, 3);
  const status =
    forecastState === 'short'
      ? 'Short'
      : forecastState === 'tight'
        ? 'Tight'
        : forecastState === 'steady'
          ? 'Steady'
          : metrics.goalSavedKobo > 0
            ? statusCopy(metrics.status)
            : 'Getting started';

  return (
    <ScreenShell title="Your money" scroll={false} canvas="paper">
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

        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <Text style={styles.kicker}>Stead</Text>
            <View style={styles.statusChip}>
              <Text style={styles.statusChipText}>{status}</Text>
            </View>
          </View>
          {fresh && issues.length ? (
            <View style={styles.heroBody}>
              <Text accessibilityRole="header" style={styles.heroLabel}>
                You can spend
              </Text>
              <Text style={styles.pausedTitle}>Spending estimate paused</Text>
              {issues.map((issue) => (
                <Text key={issue} style={styles.heroIssue}>
                  {issue}
                </Text>
              ))}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Check balances"
                style={styles.heroButton}
                onPress={() => router.push('/(app)/balances')}
              >
                <Text style={styles.heroButtonText}>Check balances</Text>
              </Pressable>
            </View>
          ) : canPreview ? (
            <View style={styles.heroBody}>
              <Text accessibilityRole="header" style={styles.heroLabel}>
                You can spend
              </Text>
              <Text style={styles.heroAmount}>
                {formatKoboAsNaira(metrics.safeToSpendKobo)}
              </Text>
              <Text style={styles.heroHint}>{stateLine}</Text>
              <Text style={styles.heroHint}>
                After setting aside {goal.name}.
              </Text>
              {metrics.cashShortfallKobo > 0 ? (
                <Text style={styles.heroIssue}>
                  You need {formatKoboAsNaira(metrics.cashShortfallKobo)} more
                  to cover the full target.
                </Text>
              ) : null}
            </View>
          ) : (
            <Text accessibilityLiveRegion="polite" style={styles.heroHint}>
              {query.isRefetching
                ? 'Updating spending estimate…'
                : 'Refresh the dashboard to try a plan.'}
            </Text>
          )}
          {!planPaused && forecast ? (
            <BalanceHorizon forecast={forecast} />
          ) : null}
          <GoalProgress
            name={goal.name}
            pct={metrics.readinessPct}
            due={goal.dueDate}
            saved={metrics.goalSavedKobo > 0}
          />
          <Text style={styles.goalAmount}>
            {formatKoboAsNaira(metrics.goalSavedKobo)} of{' '}
            {formatKoboAsNaira(goal.amountTotalKobo)}
          </Text>
        </View>

        {upcoming.length ? (
          <View style={styles.upcoming}>
            <Text style={styles.upcomingTitle}>Coming up</Text>
            {upcoming.map((item) => (
              <View
                key={`${item.entryId}-${item.date}`}
                style={styles.upcomingRow}
              >
                <Text style={styles.upcomingName}>{item.name}</Text>
                <Text style={styles.upcomingMeta}>
                  {formatTransactionDate(item.date)}
                </Text>
                <Text
                  style={[
                    styles.upcomingAmount,
                    item.kind === 'income' ? styles.income : styles.cost,
                  ]}
                >
                  {item.kind === 'income' ? '+' : '-'}
                  {formatKoboAsNaira(item.amountKobo)}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        {canPreview ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Try a change"
            style={styles.primaryAction}
            onPress={() => router.push('/(app)/what-if')}
          >
            <Text style={styles.primaryActionText}>Try a change</Text>
            <Text style={styles.primaryActionHint}>
              See a purchase or late payday. Your saved plan stays as it is.
            </Text>
          </Pressable>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open your plan"
          style={styles.destination}
          onPress={() => router.push('/(app)/plan')}
        >
          <View style={styles.destinationMark} />
          <View style={styles.destinationCopy}>
            <Text style={styles.destinationTitle}>Your plan</Text>
            <Text style={styles.destinationHint}>{planLine}</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </Pressable>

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
          <Text style={styles.detailsChevron}>{detailsOpen ? '–' : '+'}</Text>
        </Pressable>
        {detailsOpen ? (
          <View style={styles.details}>
            <Text style={styles.detailLine}>
              Goal amount {formatKoboAsNaira(goal.amountTotalKobo)}
            </Text>
            {canPreview ? (
              <>
                <Text style={styles.detailLine}>
                  Money in your accounts{' '}
                  {formatKoboAsNaira(metrics.estimatedBalanceKobo)}
                </Text>
                <Text style={styles.detailLine}>
                  Left after setting the goal aside{' '}
                  {formatKoboAsNaira(query.data.unassignedKobo)}
                </Text>
                <Text style={styles.detailLine}>Checked today</Text>
              </>
            ) : null}
            <Text style={styles.detailLabel}>
              {metrics.daysRemaining === 0
                ? 'Amount still to set aside'
                : 'Still needed each month'}
            </Text>
            <Text style={styles.detailValue}>
              {formatKoboAsNaira(metrics.paceRequiredMonthlyKobo)}
            </Text>
            <Text style={styles.detailLine}>
              How steady this looks: {metrics.stabilityScore}
            </Text>
            <Text style={styles.detailNote}>
              The spending figure sets the full goal aside before other bills
              and does not count future pay.
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  content: { gap: 14, paddingBottom: 28 },
  missing: { color: steadTheme.ink, fontSize: 16 },
  hero: {
    backgroundColor: steadTheme.navyDeep,
    borderRadius: 22,
    padding: 20,
    gap: 16,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  kicker: {
    color: steadTheme.heroMuted,
    fontWeight: '800',
    letterSpacing: 1.4,
    fontSize: 12,
  },
  statusChip: {
    backgroundColor: '#1d3b63',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  statusChipText: { color: steadTheme.white, fontWeight: '700', fontSize: 12 },
  heroBody: { gap: 8 },
  heroLabel: { color: steadTheme.heroMuted, fontWeight: '700', fontSize: 15 },
  heroAmount: {
    color: steadTheme.white,
    fontSize: 42,
    fontWeight: '800',
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  heroHint: { color: steadTheme.heroMuted, lineHeight: 20 },
  pausedTitle: { color: steadTheme.white, fontSize: 24, fontWeight: '800' },
  heroIssue: { color: '#f0d2a2', fontWeight: '700', lineHeight: 20 },
  heroButton: {
    minHeight: 44,
    alignSelf: 'flex-start',
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: steadTheme.white,
    justifyContent: 'center',
  },
  heroButtonText: { color: steadTheme.navyDeep, fontWeight: '800' },
  progressBlock: {
    gap: 8,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#234066',
  },
  progressHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    gap: 12,
  },
  goalName: {
    color: steadTheme.white,
    fontWeight: '800',
    fontSize: 20,
    flex: 1,
  },
  readinessPct: { color: steadTheme.white, fontWeight: '800', fontSize: 22 },
  track: {
    height: 8,
    borderRadius: 999,
    backgroundColor: '#234066',
    overflow: 'hidden',
  },
  fill: { height: 8, backgroundColor: '#d7e2f2', borderRadius: 999 },
  goalMeta: { color: steadTheme.heroMuted, lineHeight: 20 },
  status: { color: '#f0d2a2', fontWeight: '700' },
  goalAmount: {
    color: steadTheme.white,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  upcoming: {
    backgroundColor: steadTheme.surface,
    borderRadius: 18,
    padding: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: steadTheme.line,
  },
  upcomingTitle: {
    color: steadTheme.navyDeep,
    fontWeight: '800',
    fontSize: 16,
  },
  upcomingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 36,
  },
  upcomingName: { flex: 1, color: steadTheme.navyDeep, fontWeight: '700' },
  upcomingMeta: { color: steadTheme.muted },
  upcomingAmount: { fontWeight: '800', fontVariant: ['tabular-nums'] },
  income: { color: steadTheme.good },
  cost: { color: steadTheme.navyDeep },
  primaryAction: {
    minHeight: 72,
    borderRadius: 18,
    backgroundColor: steadTheme.navy,
    padding: 16,
    gap: 4,
    justifyContent: 'center',
  },
  primaryActionText: {
    color: steadTheme.white,
    fontWeight: '800',
    fontSize: 18,
  },
  primaryActionHint: { color: steadTheme.heroMuted, lineHeight: 20 },
  destination: {
    minHeight: 76,
    backgroundColor: steadTheme.surface,
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: steadTheme.line,
  },
  destinationMark: {
    width: 8,
    alignSelf: 'stretch',
    borderRadius: 999,
    backgroundColor: steadTheme.navy,
  },
  destinationMarkAlt: { backgroundColor: steadTheme.blue },
  destinationCopy: { flex: 1, gap: 4 },
  destinationTitle: {
    fontWeight: '800',
    fontSize: 18,
    color: steadTheme.navyDeep,
  },
  destinationHint: { color: steadTheme.muted, lineHeight: 20 },
  chevron: { color: steadTheme.navy, fontSize: 28, fontWeight: '300' },
  detailsToggle: {
    minHeight: 48,
    borderRadius: 14,
    paddingHorizontal: 14,
    backgroundColor: '#ebe4d6',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  detailsToggleText: { color: steadTheme.navyDeep, fontWeight: '800' },
  detailsChevron: { color: steadTheme.navy, fontWeight: '700', fontSize: 20 },
  details: {
    backgroundColor: steadTheme.surface,
    borderRadius: 18,
    padding: 16,
    gap: 8,
    borderWidth: 1,
    borderColor: steadTheme.line,
  },
  detailLine: { color: steadTheme.ink, lineHeight: 22 },
  detailLabel: { color: steadTheme.muted, marginTop: 4 },
  detailValue: { color: steadTheme.navyDeep, fontWeight: '800', fontSize: 22 },
  detailNote: { color: steadTheme.muted, lineHeight: 20 },
});
