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
import { LineIcon, kindIcon } from '../../src/components/line-icon';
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

const shortDayMonth = (value: string) =>
  new Date(`${value.slice(0, 10)}T00:00:00.000Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

const greetingForHour = (hour: number) => {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
};

const whenLabel = (kind: string, date: string, today: string | undefined) => {
  const day = shortDayMonth(date);
  if (today && date === today)
    return kind === 'income' ? 'Today · payday' : 'Today';
  if (kind === 'income') return `${day} · payday`;
  return day;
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
  if (!goal) {
    const issues = planningIssues(
      query.data.balanceIssues,
      query.data.checkedThrough,
    );
    const fresh = !query.isRefetchError && query.fetchStatus === 'idle';
    const canPreview = (fresh || query.isRefetchError) && !issues.length;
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
              message="Could not refresh dashboard. Showing your last saved status."
              onRetry={query.refetch}
              retrying={query.isRefetching}
            />
          ) : null}
          <View style={styles.hello}>
            <Text accessibilityRole="header" style={styles.hi}>
              {greetingForHour(new Date().getHours())}
            </Text>
            <Text style={styles.note}>
              You can still see what is safe to spend before you set a goal.
            </Text>
          </View>
          <View style={styles.hero}>
            {fresh && issues.length ? (
              <View style={styles.heroBody}>
                <Text style={styles.heroLabel}>You can spend today</Text>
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
                <Text style={styles.heroLabel}>You can spend today</Text>
                <Text style={styles.heroAmount}>
                  {formatKoboAsNaira(metrics.safeToSpendKobo)}
                </Text>
                <Text style={styles.heroHint}>
                  This keeps unmatched saved commitments aside. No goal amount
                  is reserved yet.
                </Text>
              </View>
            ) : (
              <View style={styles.heroBody}>
                <Text style={styles.heroLabel}>You can spend today</Text>
                <Text accessibilityLiveRegion="polite" style={styles.heroHint}>
                  {query.isRefetching
                    ? 'Updating spending estimate…'
                    : 'Refresh the dashboard to try a plan.'}
                </Text>
              </View>
            )}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Set a goal"
            style={styles.primaryAction}
            onPress={() => router.push('/(app)/goal')}
          >
            <Text style={styles.primaryActionText}>Set a goal</Text>
          </Pressable>
          {canPreview ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Recover when plans change"
              style={styles.secondaryActionWide}
              onPress={() => router.push('/(app)/recover')}
            >
              <Text style={styles.secondaryActionText}>
                Recover when plans change
              </Text>
            </Pressable>
          ) : null}
        </ScrollView>
      </ScreenShell>
    );
  }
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
      ? `Helping today would leave ${formatKoboAsNaira(forecast.firstGap.amountKobo)} uncovered on ${formatTransactionDate(forecast.firstGap.date)}.`
      : payday
        ? "You can help today and still cover what's coming before payday."
        : 'Add income to see the next payday.';
  const statusChip =
    forecastState === 'short'
      ? "You're short"
      : forecastState === 'tight'
        ? "You're tight"
        : forecastState === 'steady'
          ? "You're steady"
          : metrics.goalSavedKobo > 0
            ? statusCopy(metrics.status)
            : 'Getting started';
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

        <View style={styles.hello}>
          <Text accessibilityRole="header" style={styles.hi}>
            {greetingForHour(new Date().getHours())}
          </Text>
          <Text style={styles.note}>
            {"Here's where you stand before payday."}
          </Text>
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
              <Text style={styles.heroLabel}>You can spend today</Text>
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
              <Text style={styles.heroLabel}>You can spend today</Text>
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
                    <LineIcon
                      name="cal"
                      size={16}
                      color={steadTheme.white}
                      strokeWidth={2}
                    />
                    <Text style={styles.chipText}>
                      Payday {shortDayMonth(payday)}
                    </Text>
                  </View>
                ) : null}
                <View style={styles.chip}>
                  <LineIcon
                    name="check"
                    size={16}
                    color={steadTheme.white}
                    strokeWidth={2}
                  />
                  <Text style={styles.chipText}>{statusChip}</Text>
                </View>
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
            <Text style={styles.upcomingTitle}>Coming up</Text>
            {untilPayday.map((item) => (
              <View
                key={`${item.entryId}-${item.date}`}
                style={styles.upcomingRow}
              >
                <View
                  style={[
                    styles.badge,
                    item.kind === 'income' && styles.badgeIncome,
                  ]}
                >
                  <LineIcon
                    name={kindIcon(item.kind)}
                    size={20}
                    color={
                      item.kind === 'income' ? steadTheme.good : steadTheme.blue
                    }
                    strokeWidth={1.9}
                  />
                </View>
                <View style={styles.upcomingCopy}>
                  <Text style={styles.upcomingName}>{item.name}</Text>
                  <Text style={styles.upcomingMeta}>
                    {whenLabel(item.kind, item.date, today)}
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
            <View style={styles.goalTitle}>
              <LineIcon
                name="cap"
                size={19}
                color={steadTheme.blue}
                strokeWidth={1.9}
              />
              <Text style={styles.goalName}>{goal.name}</Text>
            </View>
            <Text style={styles.goalDue}>
              Due {shortDayMonth(goal.dueDate)}
            </Text>
          </View>
          <View
            accessibilityRole="progressbar"
            accessibilityLabel={`${goal.name} progress`}
            accessibilityValue={{
              min: 0,
              max: 100,
              now: metrics.readinessPct,
            }}
            style={styles.track}
          >
            <View
              style={[
                styles.fill,
                {
                  width: `${Math.max(0, Math.min(100, metrics.readinessPct))}%`,
                },
              ]}
            />
          </View>
          <Text style={styles.goalMeta}>
            {metrics.goalSavedKobo > 0
              ? `${formatKoboAsNaira(metrics.goalSavedKobo)} set aside · ${formatKoboAsNaira(goal.amountTotalKobo)} goal`
              : `Nothing set aside yet · ${formatKoboAsNaira(goal.amountTotalKobo)} goal`}
          </Text>
        </View>

        {canPreview ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="See what happens if payday is late"
            style={styles.primaryAction}
            onPress={() => router.push('/(app)/what-if')}
          >
            <LineIcon
              name="clock"
              size={18}
              color={steadTheme.white}
              strokeWidth={1.9}
            />
            <Text style={styles.primaryActionText}>
              See what happens if payday is late
            </Text>
          </Pressable>
        ) : null}

        {canPreview ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Recover when plans change"
            style={styles.secondaryActionWide}
            onPress={() => router.push('/(app)/recover')}
          >
            <Text style={styles.secondaryActionText}>
              Recover when plans change
            </Text>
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
          <View style={styles.detailsMark}>
            <LineIcon
              name={detailsOpen ? 'minus' : 'plus'}
              size={16}
              color={steadTheme.blue}
              strokeWidth={2.2}
            />
          </View>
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
              The spending figure sets aside the full goal and saved
              commitments, and does not count future pay.
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  content: { gap: 0, paddingBottom: 112 },
  missing: { color: steadTheme.ink, fontSize: 16 },
  hello: { paddingTop: 8, paddingBottom: 18, gap: 6 },
  hi: {
    color: steadTheme.ink,
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.9,
  },
  note: { color: steadTheme.muted, fontSize: 16 },
  hero: {
    backgroundColor: steadTheme.navy,
    borderRadius: 28,
    padding: 22,
  },
  heroShort: { backgroundColor: '#163f3b' },
  heroTight: { backgroundColor: '#245e58' },
  heroBody: { gap: 0 },
  heroLabel: { color: steadTheme.heroMuted, fontSize: 15 },
  heroAmount: {
    color: steadTheme.white,
    fontSize: 50,
    fontWeight: '800',
    letterSpacing: -2,
    marginTop: 6,
    marginBottom: 8,
    fontVariant: ['tabular-nums'],
  },
  heroHint: { color: '#e7f4f1', lineHeight: 24, fontSize: 17 },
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  chip: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 999,
    paddingHorizontal: 11,
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipText: { color: steadTheme.white, fontWeight: '700', fontSize: 13 },
  upcoming: { paddingTop: 18 },
  upcomingTitle: {
    color: steadTheme.ink,
    fontWeight: '800',
    fontSize: 18,
    marginBottom: 4,
  },
  upcomingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: steadTheme.line,
    paddingVertical: 11,
  },
  badge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: steadTheme.mist,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeIncome: { backgroundColor: '#e3f3e6' },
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
  upcomingMeta: { color: steadTheme.note, fontSize: 13, marginTop: 2 },
  upcomingAmount: { fontWeight: '800', fontVariant: ['tabular-nums'] },
  income: { color: steadTheme.good },
  cost: { color: steadTheme.ink },
  goalOnce: {
    marginTop: 14,
    backgroundColor: steadTheme.surface,
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  goalHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  goalTitle: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  goalName: { color: steadTheme.ink, fontWeight: '800', fontSize: 16, flex: 1 },
  goalDue: { color: steadTheme.ink, fontWeight: '800', fontSize: 16 },
  track: {
    height: 8,
    borderRadius: 99,
    backgroundColor: steadTheme.mist,
    marginTop: 10,
    overflow: 'hidden',
  },
  fill: { height: 8, backgroundColor: steadTheme.blue, borderRadius: 99 },
  goalMeta: { color: steadTheme.muted, fontSize: 14, marginTop: 8 },
  primaryAction: {
    marginTop: 14,
    minHeight: 52,
    borderRadius: 26,
    backgroundColor: steadTheme.blue,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 15,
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
  secondaryActionWide: {
    marginTop: 10,
    minHeight: 52,
    borderRadius: 26,
    backgroundColor: steadTheme.mist,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 15,
  },
  secondaryActionText: {
    color: steadTheme.ink,
    fontWeight: '800',
    fontSize: 16,
  },
  detailsToggle: {
    minHeight: 48,
    paddingHorizontal: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  detailsToggleText: { color: steadTheme.navy, fontWeight: '800' },
  detailsMark: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: steadTheme.mist,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
