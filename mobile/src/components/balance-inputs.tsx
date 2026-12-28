import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Pressable, Text, View, StyleSheet } from 'react-native';
import { StableTextInput } from './stable-text-input';
import { getBalances } from '../lib/api';
import { useAuth } from '../lib/auth-state';
import { sessionQueryKeys } from '../lib/session-query-cache';
import type { BalanceAccount } from '../contracts/generated/types.gen';

export function useBalances() {
  const { token } = useAuth();
  return useQuery({
    queryKey: sessionQueryKeys.balances(token),
    queryFn: () => getBalances(),
    enabled: Boolean(token),
    retry: false,
    staleTime: 0,
  });
}

type Props = {
  accounts: BalanceAccount[];
  selected?: string;
  onSelect: (id: string) => void;
  reference?: string;
  onReference?: (value: string) => void;
  disabled?: boolean;
};
export function BalanceInputs({
  accounts,
  selected,
  onSelect,
  reference,
  onReference,
  disabled,
}: Props) {
  if (!accounts.length) return null;
  return (
    <View style={styles.box}>
      <Text style={styles.title}>Account</Text>
      <View style={styles.choices}>
        {accounts.map(({ id, name }) => (
          <Pressable
            key={id}
            accessibilityRole="radio"
            accessibilityState={{ checked: id === selected, disabled }}
            disabled={disabled}
            onPress={() => onSelect(id)}
            style={[styles.choice, id === selected && styles.selected]}
          >
            <Text style={{ color: id === selected ? '#ffffff' : '#134192' }}>
              {name}
            </Text>
          </Pressable>
        ))}
      </View>
      {!selected ? (
        <Text>Select an account to include this activity in your plan.</Text>
      ) : null}
      {selected && onReference ? (
        <>
          <Text style={styles.title}>
            Internal transfer reference (optional)
          </Text>
          <Text>
            For transfers between your accounts, use the same unique reference
            on both entries. Leave goal linking off.
          </Text>
          <StableTextInput
            accessibilityLabel="Internal transfer reference"
            style={styles.field}
            value={reference}
            onChangeText={onReference}
            maxLength={40}
            editable={!disabled}
            autoCapitalize="none"
          />
        </>
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({
  box: { gap: 8 },
  title: { fontSize: 15, fontWeight: '600', color: '#20395b' },
  field: {
    borderColor: '#8292a3',
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
  },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 10,
    borderColor: '#254e92',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  selected: { backgroundColor: '#254e92' },
});
