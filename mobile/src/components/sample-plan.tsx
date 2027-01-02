import React, { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { CashFlowPreview } from './cash-flow-preview';
import { ScreenShell } from './screen-shell';
import { steadTheme } from '../theme';

// Fixed dates keep the discovery exercise reproducible without opening a session.
const today = '2027-01-10';
const balance = {
  goal: {
    name: 'Rent',
    dueDate: '2027-02-01T00:00:00.000Z',
    amountTotalKobo: 120_000_000,
  },
  metrics: {
    estimatedBalanceKobo: 108_000_000,
    remainingObligationKobo: 30_000_000,
  },
};

export function SamplePlan({ onClose }: { onClose: () => void }) {
  const [lowerPay, setLowerPay] = useState(false);
  return (
    <ScreenShell title="Sample plan" canvas="paper">
      <Pressable
        accessibilityRole="button"
        onPress={onClose}
        style={styles.link}
      >
        <Text style={styles.action}>Back to sign-in</Text>
      </Pressable>
      <Text style={styles.body}>
        Fictional figures for 10 Jan 2027. Nothing here is saved.
      </Text>
      <Text style={styles.question}>Can you spend ₦50,000 today?</Text>
      <Text style={styles.body}>
        Your ₦1,080,000 includes ₦900,000 set aside for ₦1,200,000 rent due 1
        Feb. Keep another ₦20,000 in reserve.
      </Text>
      <Text style={styles.body}>
        Salary expected on 20 Jan is {lowerPay ? '₦240,000' : '₦400,000'}.
        Switching salary resets the example.
      </Text>
      <Pressable
        accessibilityRole="button"
        style={styles.link}
        onPress={() => setLowerPay(!lowerPay)}
      >
        <Text style={styles.action}>
          {lowerPay ? 'Restore original salary' : 'Try a smaller salary'}
        </Text>
      </Pressable>
      <CashFlowPreview
        key={String(lowerPay)}
        today={today}
        snapshot={balance}
        initialPurchase="50000"
        initialEntries={[
          { kind: 'bill', name: 'Reserve', date: today, naira: '20000' },
          {
            kind: 'bill',
            name: 'Essentials',
            date: '2027-01-14',
            naira: '90000',
          },
          {
            kind: 'income',
            name: 'Salary',
            date: '2027-01-20',
            naira: lowerPay ? '240000' : '400000',
          },
          {
            kind: 'bill',
            name: 'Repayment',
            date: '2027-01-23',
            naira: '60000',
          },
        ]}
      />
    </ScreenShell>
  );
}
const styles = StyleSheet.create({
  body: { fontSize: 16, lineHeight: 22, color: steadTheme.ink },
  question: { fontSize: 21, fontWeight: '800', color: steadTheme.navy },
  link: { minHeight: 44, justifyContent: 'center' },
  action: {
    fontWeight: '700',
    color: steadTheme.navyDeep,
    textDecorationLine: 'underline',
  },
});
