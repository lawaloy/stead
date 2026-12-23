import React, { useState } from 'react';
import { Pressable, Text, TextInput, View, StyleSheet } from 'react-native';
import { useMutation } from '@tanstack/react-query';
import { Stack, Link } from 'expo-router';
import type {
  BalanceAccount,
  BalanceInput,
} from '../../src/contracts/generated/types.gen';
import { ScreenShell } from '../../src/components/screen-shell';
import { useBalances } from '../../src/components/balance-inputs';
import { saveBalance, keepSeparatePayments } from '../../src/lib/api';
import { useAuth } from '../../src/lib/auth-state';
import { queryClient } from '../../src/lib/query-client';
import { sessionQueryKeys } from '../../src/lib/session-query-cache';
import {
  dateInputToIso,
  koboToNairaInput,
  formatKoboAsNaira,
  optionalNairaInputToKobo,
} from '../../src/lib/transactions';

const fields = {
  name: 'Account name',
  openingOn: 'Opening date (YYYY-MM-DD)',
  opening: 'Balance before the first entry on that date (₦)',
  checkedOn: 'Checked through (YYYY-MM-DD)',
  closing: 'Balance in your account at that cutoff (₦)',
};

function formFor(date: string, account?: BalanceAccount) {
  return {
    id: account?.id,
    name: account?.name ?? '',
    openingOn: account?.openingOn ?? date,
    checkedOn: account?.checkedOn ?? date,
    opening: account ? koboToNairaInput(account.openingKobo) : '',
    closing: account ? koboToNairaInput(account.closingKobo) : '',
    coverage: account?.coverage ?? ('incomplete' as BalanceInput['coverage']),
  };
}
function amount(text: string) {
  const value = text.trim();
  const negative = value.startsWith('-');
  const n = optionalNairaInputToKobo(negative ? value.slice(1) : value);
  return n == null ? null : negative ? -n : n;
}

function Action({
  title,
  press,
  disabled = false,
}: {
  title: string;
  press: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      accessibilityState={{ disabled }}
      style={[styles.action, disabled && styles.busy]}
      onPress={press}
    >
      <Text style={styles.actionText}>{title}</Text>
    </Pressable>
  );
}

export default function BalancesScreen() {
  const { token } = useAuth();
  const query = useBalances();
  const [form, setForm] = useState<ReturnType<typeof formFor> | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const mutation = useMutation({
    mutationFn: (input: BalanceInput | { ids: string[] }) =>
      'ids' in input ? keepSeparatePayments(input) : saveBalance(input),
    onSuccess: async () => {
      setForm(null);
      setError('');
      await Promise.all(
        [
          sessionQueryKeys.dashboard(token),
          sessionQueryKeys.transactions(token),
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
      setNotice('Saved. Review your updated balances below.');
    },
  });
  const sheet = query.data;
  const busy = mutation.isPending || query.isFetching;
  const open = (account?: BalanceAccount) => {
    setForm(formFor(sheet!.asOf, account));
    setNotice('');
    setError('');
    mutation.reset();
  };
  const submit = () => {
    if (!form || !sheet) return;
    const openingKobo = amount(form.opening),
      closingKobo = amount(form.closing);
    if (!form.name.trim() || openingKobo === null || closingKobo === null) {
      setError('Enter a name and both balances with up to two decimal places.');
      return;
    }
    if (
      !dateInputToIso(form.openingOn) ||
      !dateInputToIso(form.checkedOn) ||
      form.openingOn > form.checkedOn ||
      form.checkedOn > sheet.asOf
    ) {
      setError('Use valid dates, from the opening date through today (UTC).');
      return;
    }
    setError('');
    setNotice('');
    mutation.mutate({
      id: form.id,
      name: form.name.trim(),
      currency: sheet.currency,
      openingOn: form.openingOn,
      openingKobo,
      checkedOn: form.checkedOn,
      closingKobo,
      coverage: form.coverage,
    });
  };
  return (
    <ScreenShell title="Account balances">
      <Stack.Screen options={{ title: 'Account balances' }} />
      <Text style={styles.help}>
        Use a nickname, never your account number. Check each account against
        your own records for today (UTC).
      </Text>
      {query.isError ? (
        <>
          <Text accessibilityRole="alert">
            Could not refresh balances. Check your connection.
          </Text>
          <Action title="Retry" press={() => void query.refetch()} />
        </>
      ) : !sheet ? (
        <Text>Loading accounts…</Text>
      ) : (
        <>
          {mutation.isError ? (
            <Text accessibilityRole="alert">{mutation.error.message}</Text>
          ) : null}
          {notice ? (
            <Text accessibilityLiveRegion="polite">{notice}</Text>
          ) : null}
          {form ? (
            <View style={styles.card}>
              <Text style={styles.title}>
                {form.id ? 'Check account' : 'Add account'} · {sheet.currency}
              </Text>
              {(Object.keys(fields) as (keyof typeof fields)[]).map((key) => (
                <View key={key}>
                  <Text>{fields[key]}</Text>
                  <TextInput
                    accessibilityLabel={fields[key]}
                    style={styles.input}
                    value={form[key]}
                    editable={!busy}
                    maxLength={key === 'name' ? 60 : 24}
                    onChangeText={(v) => setForm({ ...form, [key]: v })}
                  />
                </View>
              ))}
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: form.coverage === 'complete' }}
                disabled={busy}
                style={styles.toggle}
                onPress={() =>
                  setForm({
                    ...form,
                    coverage:
                      form.coverage === 'complete' ? 'incomplete' : 'complete',
                  })
                }
              >
                <Text>
                  {form.coverage === 'complete' ? '☑' : '☐'} I have included all
                  activity through the check date
                </Text>
              </Pressable>
              {error ? <Text accessibilityRole="alert">{error}</Text> : null}
              <Action title="Save and check" press={submit} disabled={busy} />
              <Action
                title="Cancel"
                press={() => setForm(null)}
                disabled={busy}
              />
            </View>
          ) : (
            <>
              <View style={styles.card}>
                <Text style={styles.title}>
                  {sheet.issues.length ? 'Review needed' : 'Balances checked'} ·{' '}
                  {sheet.asOf}
                </Text>
                {sheet.issues.length ? (
                  sheet.issues.map((issue) => (
                    <Text key={issue} style={styles.warning}>
                      {issue}
                    </Text>
                  ))
                ) : (
                  <>
                    <Text>
                      Combined balance {formatKoboAsNaira(sheet.totalKobo)}
                    </Text>
                    <Text>
                      Income since opening, excluding transfers{' '}
                      {formatKoboAsNaira(sheet.externalIncomeKobo)}
                    </Text>
                  </>
                )}
                <Link href="/(app)/transactions" style={styles.link}>
                  <Text>Review or correct activity</Text>
                </Link>
              </View>
              <Action
                title="Add account"
                press={() => open()}
                disabled={busy}
              />
              {sheet.accounts.map((account) => (
                <View style={styles.card} key={account.id}>
                  <Text style={styles.title}>
                    {account.name} · {account.currency}
                  </Text>
                  <Text>
                    Opening on {account.openingOn} ·{' '}
                    {formatKoboAsNaira(account.openingKobo)}
                  </Text>
                  <Text>
                    Reported on {account.checkedOn} ·{' '}
                    {formatKoboAsNaira(account.closingKobo)}
                  </Text>
                  <Text>
                    Calculated through {sheet.asOf} ·{' '}
                    {formatKoboAsNaira(account.calculatedKobo)}
                  </Text>
                  {account.differenceKobo !== 0 ? (
                    <Text style={styles.warning}>
                      Difference on {account.checkedOn} ·{' '}
                      {formatKoboAsNaira(account.differenceKobo)}
                    </Text>
                  ) : null}
                  <Action
                    title={'Check ' + account.name}
                    press={() => open(account)}
                    disabled={busy}
                  />
                </View>
              ))}
              {sheet.possibleDuplicates.map((group) => (
                <View style={styles.card} key={group[0].id}>
                  <Text style={styles.title}>
                    Possible duplicate ·{' '}
                    {sheet.accounts.find((a) => a.id === group[0].cashAccountId)
                      ?.name ?? 'Unassigned'}
                  </Text>
                  {group.map((row) => (
                    <Text key={row.id}>
                      {row.occurredAt.slice(0, 10)} · {row.note} ·{' '}
                      {formatKoboAsNaira(row.amountKobo)} {row.direction}
                    </Text>
                  ))}
                  <Text>
                    If these refer to one payment, delete the extra entry in
                    Activity.
                  </Text>
                  <Action
                    title="Keep as separate payments"
                    disabled={busy}
                    press={() => {
                      setNotice('');
                      mutation.mutate({ ids: group.map((row) => row.id) });
                    }}
                  />
                </View>
              ))}
              <Action
                title="Refresh balances"
                disabled={busy}
                press={() => void query.refetch()}
              />
            </>
          )}
        </>
      )}
    </ScreenShell>
  );
}
const styles = StyleSheet.create({
  help: { lineHeight: 20, color: '#43536f', marginBottom: 12 },
  card: {
    padding: 14,
    marginVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#cfdaeb',
    backgroundColor: 'white',
    gap: 10,
  },
  title: { fontSize: 18, fontWeight: '700', color: '#10274c' },
  warning: { color: '#884800', lineHeight: 20 },
  input: {
    marginTop: 4,
    borderRadius: 8,
    borderColor: '#7f91ab',
    borderWidth: 1,
    padding: 10,
    fontSize: 16,
  },
  toggle: { minHeight: 44, justifyContent: 'center' },
  link: { color: '#134192', paddingVertical: 10, fontWeight: '600' },
  action: {
    backgroundColor: '#14468e',
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
    minHeight: 44,
  },
  actionText: { color: 'white', fontWeight: '600' },
  busy: { opacity: 0.6 },
});
