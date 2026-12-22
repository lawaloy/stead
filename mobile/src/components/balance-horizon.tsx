import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { PlanForecast } from '../contracts/generated/types.gen';
import {
  horizonThroughPaydays,
  nextPayday,
  projectForecastBalances,
} from '../lib/project-balances';
import { formatKoboAsNaira, formatTransactionDate } from '../lib/transactions';
import { steadTheme } from '../theme';

const shortDay = (date: string) =>
  new Date(`${date}T00:00:00.000Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

export function BalanceHorizon({ forecast }: { forecast: PlanForecast }) {
  if (!forecast.days.length) return null;
  const points = horizonThroughPaydays(
    forecast,
    projectForecastBalances(forecast),
  );
  if (points.length < 2) return null;
  const values = points.map((point) => point.balanceKobo);
  const min = Math.min(...values, 0);
  const max = Math.max(...values, 1);
  const span = Math.max(1, max - min);
  const payday = nextPayday(forecast);
  const lowestIndex = values.indexOf(Math.min(...values));

  return (
    <View
      accessibilityRole="summary"
      accessibilityLabel="Projected balance through the next payday"
      style={styles.wrap}
    >
      <Text style={styles.title}>Through the next payday</Text>
      <View style={styles.chart}>
        {points.map((point, index) => {
          const height = 18 + ((point.balanceKobo - min) / span) * 46;
          const paydayMark = payday === point.date;
          return (
            <View key={`${point.date}-${index}`} style={styles.col}>
              <View
                style={[
                  styles.bar,
                  { height },
                  point.balanceKobo < 0 && styles.barShort,
                  paydayMark && styles.barPay,
                  index === lowestIndex && styles.barLow,
                ]}
              />
              <Text style={styles.tick}>{shortDay(point.date)}</Text>
              <Text style={styles.mark}>
                {index === 0
                  ? 'now'
                  : paydayMark
                    ? 'pay'
                    : index === lowestIndex
                      ? 'low'
                      : point.incomeKobo > 0
                        ? 'in'
                        : point.costsKobo > 0
                          ? 'out'
                          : ' '}
              </Text>
            </View>
          );
        })}
      </View>
      <Text style={styles.legend}>
        Each bar is the balance that day. Pay raises it, bills lower it.
      </Text>
      <Text style={styles.caption}>
        Lowest balance before payday {formatKoboAsNaira(forecast.lowestKobo)}
        {payday ? ` · payday ${formatTransactionDate(payday)}` : ''}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  title: { color: steadTheme.heroMuted, fontWeight: '700' },
  chart: {
    minHeight: 96,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 4,
  },
  col: { flex: 1, alignItems: 'center', gap: 3 },
  bar: {
    width: '72%',
    borderRadius: 4,
    backgroundColor: '#d7e2f2',
  },
  barPay: { backgroundColor: '#f4efe4' },
  barLow: { backgroundColor: '#c9d7ee' },
  barShort: { backgroundColor: '#e2b4a4' },
  tick: { color: steadTheme.heroMuted, fontSize: 10 },
  mark: { color: '#f0d2a2', fontSize: 10, fontWeight: '700', minHeight: 12 },
  legend: { color: steadTheme.heroMuted, fontSize: 12, lineHeight: 16 },
  caption: { color: steadTheme.heroMuted, lineHeight: 18 },
});
