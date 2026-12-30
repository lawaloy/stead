import React, { useState } from 'react';
import { Pressable, Text, View, StyleSheet } from 'react-native';
import { StableTextInput } from '../../src/components/stable-text-input';
import { useMutation } from '@tanstack/react-query';
import { Stack, Link } from 'expo-router';
import type {
  BalanceAccount,
  BalanceInput,
} from '../../src/contracts/generated/types.gen';
import { ScreenShell } from '../../src/components/screen-shell';
import { DateEntry } from '../../src/components/date-entry';
import { AMOUNT_KEYBOARD_ACCESSORY_ID } from '../../src/components/keyboard-done';
import { steadTheme } from '../../src/theme';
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

const toggleSign = (value: string) =>
  value.startsWith('-') ? value.slice(1) : `-${value}`;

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
  const [daily, setDaily] = useState(false);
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
          sessionQueryKeys.plan(token),
          sessionQueryKeys.transactions(token),
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
      setNotice('Saved. Review your updated balances below.');
    },
  });
  const sheet = query.data;
  const busy = mutation.isPending || query.isFetching;
  const open = (account?: BalanceAccount, todayOnly = false) => {
    const draft = formFor(sheet!.asOf, account);
    setDaily(todayOnly);
    setForm(
      todayOnly
        ? {
            ...draft,
            checkedOn: sheet!.asOf,
            closing: '',
            coverage: 'incomplete',
          }
        : draft,
    );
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
      setError('Choose dates from the opening day through today.');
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
                {daily
                  ? 'Check ' + form.name + ' today'
                  : form.id
                    ? 'Check account'
                    : 'Add account'}{' '}
                · {sheet.currency}
              </Text>
              {daily ? (
                <Text style={styles.help}>
                  Enter the current balance from your own records for{' '}
                  {form.checkedOn} (UTC). The opening balance stays unchanged.
                </Text>
              ) : (
                <>
                  <View>
                    <Text style={styles.fieldLabel}>Account name</Text>
                    <StableTextInput
                      testID="balance-name"
                      accessibilityLabel="Account name"
                      style={styles.input}
                      value={form.name}
                      editable={!busy}
                      maxLength={60}
                      onChangeText={(name) => setForm({ ...form, name })}
                    />
                  </View>
                  <DateEntry
                    label="Opening date"
                    value={form.openingOn}
                    onChange={(openingOn) => setForm({ ...form, openingOn })}
                  />
                  <View>
                    <Text style={styles.fieldLabel}>
                      Balance before the first entry on that date (₦)
                    </Text>
                    <StableTextInput
                      testID="balance-opening"
                      accessibilityLabel="Balance before the first entry on that date (₦)"
                      style={styles.input}
                      value={form.opening}
                      editable={!busy}
                      maxLength={24}
                      keyboardType="decimal-pad"
                      inputAccessoryViewID={AMOUNT_KEYBOARD_ACCESSORY_ID}
                      onChangeText={(opening) => setForm({ ...form, opening })}
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Toggle negative opening balance"
                      disabled={busy}
                      onPress={() =>
                        setForm({ ...form, opening: toggleSign(form.opening) })
                      }
                      style={styles.signToggle}
                    >
                      <Text style={styles.signToggleText}>
                        {form.opening.startsWith('-')
                          ? 'Use a positive opening balance'
                          : 'Use a negative opening balance'}
                      </Text>
                    </Pressable>
                  </View>
                  <DateEntry
                    label="Checked through"
                    value={form.checkedOn}
                    onChange={(checkedOn) => setForm({ ...form, checkedOn })}
                  />
                </>
              )}
              <View>
                <Text style={styles.fieldLabel}>
                  Balance in your account at that cutoff (₦)
                </Text>
                <StableTextInput
                  testID="balance-closing"
                  accessibilityLabel="Balance in your account at that cutoff (₦)"
                  style={styles.input}
                  value={form.closing}
                  editable={!busy}
                  maxLength={24}
                  keyboardType="decimal-pad"
                  inputAccessoryViewID={AMOUNT_KEYBOARD_ACCESSORY_ID}
                  onChangeText={(closing) => setForm({ ...form, closing })}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Toggle negative closing balance"
                  disabled={busy}
                  onPress={() =>
                    setForm({ ...form, closing: toggleSign(form.closing) })
                  }
                  style={styles.signToggle}
                >
                  <Text style={styles.signToggleText}>
                    {form.closing.startsWith('-')
                      ? 'Use a positive closing balance'
                      : 'Use a negative closing balance'}
                  </Text>
                </Pressable>
              </View>
              <Pressable
                testID="balance-complete"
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
                  {account.checkedOn !== sheet.asOf ||
                  account.differenceKobo !== 0 ||
                  account.coverage === 'incomplete' ? (
                    <Action
                      title={'Check ' + account.name + ' today'}
                      press={() => open(account, true)}
                      disabled={busy}
                    />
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
  help: { lineHeight: 20, color: steadTheme.muted, marginBottom: 12 },
  card: {
    padding: 14,
    marginVertical: 10,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: steadTheme.line,
    backgroundColor: steadTheme.surface,
    gap: 10,
  },
  title: { fontSize: 18, fontWeight: '700', color: steadTheme.navyDeep },
  warning: { color: steadTheme.warn, lineHeight: 20 },
  fieldLabel: { color: steadTheme.muted, fontWeight: '700' },
  input: {
    marginTop: 4,
    borderRadius: 14,
    borderColor: steadTheme.line,
    borderWidth: 1,
    padding: 12,
    fontSize: 16,
    minHeight: 48,
    color: steadTheme.ink,
    backgroundColor: steadTheme.white,
  },
  signToggle: { minHeight: 44, justifyContent: 'center' },
  signToggleText: { color: steadTheme.blue, fontWeight: '700' },
  toggle: { minHeight: 44, justifyContent: 'center' },
  link: { color: steadTheme.blue, paddingVertical: 10, fontWeight: '600' },
  action: {
    backgroundColor: steadTheme.navy,
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
    minHeight: 44,
  },
  actionText: { color: 'white', fontWeight: '600' },
  busy: { opacity: 0.6 },
});
