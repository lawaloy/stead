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

const shortMonth = (value: string) =>
  new Date(`${value.slice(0, 10)}T00:00:00.000Z`).toLocaleDateString('en-GB', {
    month: 'short',
    timeZone: 'UTC',
  });

const shortDayMonth = (value: string) =>
  new Date(`${value.slice(0, 10)}T00:00:00.000Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

const occurrenceKind = (
  kind: string,
  date: string,
  today: string | undefined,
) => {
  if (today && date === today) return 'Today';
  if (kind === 'income') return 'Payday';
  if (kind === 'repayment') return 'Repayment';
  if (kind === 'essential') return 'Essential';
  if (kind === 'goal') return 'Goal';
  return 'Bill';
};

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

  useFocusEffect(
    useCallback(() => {
      if (!token) return;
      void refetch({ cancelRefetch: false });
      void refetchPlan({ cancelRefetch: false });
    }, [refetch, refetchPlan, token]),
  );

  if (query.isLoading) {
    return (
      <ScreenShell title="Your money" hideTitle scroll={false} canvas="paper">
        <LoadingFeedback message="Loading stability metrics..." />
      </ScreenShell>
    );
  }

  if (!query.data) {
    return (
      <ScreenShell title="Your money" hideTitle scroll={false} canvas="paper">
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
      <ScreenShell title="Your money" hideTitle scroll={false} canvas="paper">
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
  const forecastState =
    planPaused || !forecast || !planQuery.data?.entries.length
      ? 'paused'
      : planState(forecast);
  const payday =
    [...(planQuery.data?.occurrences ?? [])]
      .filter((occurrence) => occurrence.kind === 'income')
      .map((occurrence) => occurrence.date)
      .sort()[0] ?? (forecast ? nextPayday(forecast) : undefined);
  const today = forecast?.today ?? query.data.checkedThrough ?? undefined;
  const stateLine = planPaused
    ? 'Check balances to see what you can do today.'
    : forecast?.firstGap
      ? `Short by ${formatKoboAsNaira(forecast.firstGap.amountKobo)} on ${formatTransactionDate(forecast.firstGap.date)}.`
      : payday
        ? "Enough to help today and still cover what's due before payday."
        : 'Add income to see the next payday.';
  const upcoming = [...(planQuery.data?.occurrences ?? [])].sort(
    (left, right) => left.date.localeCompare(right.date),
  );
  const throughPayday = payday
    ? upcoming.filter((item) => item.date <= payday)
    : upcoming.slice(0, 4);
  const nextAfterPayday = payday
    ? upcoming.find((item) => item.date > payday)
    : undefined;
  const untilPayday = nextAfterPayday
    ? [...throughPayday, nextAfterPayday]
    : throughPayday;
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
    <ScreenShell title="Your money" hideTitle scroll={false} canvas="paper">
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

        <View style={styles.statusRow}>
          <View style={styles.statusChip}>
            <Text style={styles.statusChipText}>{status}</Text>
          </View>
        </View>

        <View
          style={[
            styles.hero,
            forecastState === 'short' && styles.heroShort,
            forecastState === 'tight' && styles.heroTight,
          ]}
        >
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
              {metrics.cashShortfallKobo > 0 ? (
                <Text style={styles.heroIssue}>
                  You need {formatKoboAsNaira(metrics.cashShortfallKobo)} more
                  to cover the full target.
                </Text>
              ) : null}
              <View style={styles.chips}>
                {payday ? (
                  <View style={styles.chip}>
                    <Text style={styles.chipText}>
                      Payday {shortDayMonth(payday)}
                    </Text>
                  </View>
                ) : null}
                {!planPaused && forecast && planQuery.data?.entries.length ? (
                  <View style={styles.chip}>
                    <Text style={styles.chipText}>
                      Lowest {formatKoboAsNaira(forecast.lowestKobo)}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
          ) : (
            <Text accessibilityLiveRegion="polite" style={styles.heroHint}>
              {query.isRefetching
                ? 'Updating spending estimate…'
                : 'Refresh the dashboard to try a plan.'}
            </Text>
          )}
        </View>

        {untilPayday.length ? (
          <View style={styles.upcoming}>
            <Text style={styles.upcomingTitle}>
              {payday ? 'UNTIL PAYDAY' : 'COMING UP'}
            </Text>
            {untilPayday.map((item) => (
              <View
                key={`${item.entryId}-${item.date}`}
                style={styles.upcomingRow}
              >
                <View style={styles.tile}>
                  <Text style={styles.tileDay}>{item.date.slice(8)}</Text>
                  <Text style={styles.tileMonth}>{shortMonth(item.date)}</Text>
                </View>
                <View style={styles.upcomingCopy}>
                  <Text style={styles.upcomingName}>{item.name}</Text>
                  <Text style={styles.upcomingMeta}>
                    {occurrenceKind(item.kind, item.date, today)}
                  </Text>
                </View>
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

        <View style={styles.goalOnce}>
          <View style={styles.goalHead}>
            <Text accessibilityRole="header" style={styles.goalName}>
              {goal.name}
            </Text>
            <Text style={styles.readinessPct}>{metrics.readinessPct}%</Text>
          </View>
          <Text style={styles.goalMeta}>
            {metrics.readinessPct}% set aside · due{' '}
            {formatTransactionDate(goal.dueDate)}
          </Text>
        </View>

        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open your plan"
            style={styles.primaryAction}
            onPress={() => router.push('/(app)/plan')}
          >
            <Text style={styles.primaryActionText}>See your plan</Text>
          </Pressable>
          {canPreview ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Try a change"
              style={styles.secondaryAction}
              onPress={() => router.push('/(app)/what-if')}
            >
              <Text style={styles.secondaryActionText}>Try a change</Text>
            </Pressable>
          ) : null}
        </View>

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
                <Text style={styles.detailLine}>Balances checked today</Text>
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
  content: { gap: 18, paddingBottom: 96 },
  missing: { color: steadTheme.ink, fontSize: 16 },
  statusRow: { alignItems: 'flex-end' },
  statusChip: {
    backgroundColor: steadTheme.ink,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  statusChipText: { color: steadTheme.white, fontWeight: '700', fontSize: 13 },
  hero: {
    backgroundColor: steadTheme.clay,
    borderRadius: 28,
    padding: 22,
    gap: 12,
  },
  heroShort: { backgroundColor: '#8f3b32' },
  heroTight: { backgroundColor: '#b8613a' },
  heroBody: { gap: 10 },
  heroLabel: { color: steadTheme.heroMuted, fontWeight: '700', fontSize: 16 },
  heroAmount: {
    color: steadTheme.white,
    fontSize: 48,
    fontWeight: '800',
    letterSpacing: -1.4,
    fontVariant: ['tabular-nums'],
  },
  heroHint: { color: steadTheme.white, lineHeight: 22, fontSize: 16 },
  pausedTitle: { color: steadTheme.white, fontSize: 24, fontWeight: '800' },
  heroIssue: { color: '#ffe8c8', fontWeight: '700', lineHeight: 20 },
  heroButton: {
    minHeight: 44,
    alignSelf: 'flex-start',
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: steadTheme.white,
    justifyContent: 'center',
  },
  heroButtonText: { color: steadTheme.ink, fontWeight: '800' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  chip: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipText: { color: steadTheme.white, fontWeight: '700', fontSize: 13 },
  upcoming: { gap: 4 },
  upcomingTitle: {
    color: steadTheme.muted,
    fontWeight: '800',
    fontSize: 12,
    letterSpacing: 1.2,
    marginBottom: 6,
  },
  upcomingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    borderBottomWidth: 1,
    borderBottomColor: steadTheme.line,
    paddingVertical: 8,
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
  upcomingCopy: { flex: 1, gap: 2 },
  upcomingName: { color: steadTheme.ink, fontWeight: '800', fontSize: 16 },
  upcomingMeta: { color: steadTheme.muted },
  upcomingAmount: { fontWeight: '800', fontVariant: ['tabular-nums'] },
  income: { color: steadTheme.good },
  cost: { color: steadTheme.ink },
  goalOnce: { gap: 4 },
  goalHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  goalName: { color: steadTheme.ink, fontWeight: '800', fontSize: 16, flex: 1 },
  readinessPct: { color: steadTheme.ink, fontWeight: '800', fontSize: 16 },
  goalMeta: { color: steadTheme.muted },
  actions: { flexDirection: 'row', gap: 10 },
  primaryAction: {
    flex: 1,
    minHeight: 52,
    borderRadius: 16,
    backgroundColor: steadTheme.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryActionText: {
    color: steadTheme.white,
    fontWeight: '800',
    fontSize: 16,
  },
  secondaryAction: {
    flex: 1,
    minHeight: 52,
    borderRadius: 16,
    backgroundColor: steadTheme.mist,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryActionText: {
    color: steadTheme.ink,
    fontWeight: '800',
    fontSize: 16,
  },
  detailsToggle: {
    minHeight: 48,
    borderRadius: 14,
    paddingHorizontal: 14,
    backgroundColor: steadTheme.tile,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  detailsToggleText: { color: steadTheme.ink, fontWeight: '800' },
  detailsChevron: { color: steadTheme.ink, fontWeight: '700', fontSize: 20 },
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
  detailValue: { color: steadTheme.ink, fontWeight: '800', fontSize: 22 },
  detailNote: { color: steadTheme.muted, lineHeight: 20 },
});
