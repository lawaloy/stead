import React from 'react';
import { Link, Stack, useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../src/lib/auth-state';

const LogoutButton = () => {
  const { logout } = useAuth();
  const router = useRouter();

  return (
    <Pressable
      testID="app-logout"
      onPress={async () => {
        await logout();
        router.replace('/(auth)/request-otp');
      }}
      style={{ marginRight: 12 }}
    >
      <Text style={{ color: '#c02020', fontWeight: '700' }}>Logout</Text>
    </Pressable>
  );
};

const TopNav = () => (
  <SafeAreaView edges={['top']} style={{ backgroundColor: '#ffffff' }}>
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-around',
        paddingVertical: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#e5eaf4',
      }}
    >
      <Link href="/(app)/dashboard" testID="nav-dashboard">
        Dashboard
      </Link>
      <Link href="/(app)/plan" testID="nav-plan">
        Plan
      </Link>
      <Link href="/(app)/goal" testID="nav-goal">
        Goal
      </Link>
      <Link href="/(app)/transactions" testID="nav-activity">
        Activity
      </Link>
      <Link href="/(app)/alerts" testID="nav-alerts">
        Alerts
      </Link>
      <Link href="/(app)/account" testID="nav-account">
        Account
      </Link>
    </View>
  </SafeAreaView>
);

export default function AppLayout() {
  return (
    <>
      <TopNav />
      <Stack
        screenOptions={{
          headerRight: () => <LogoutButton />,
        }}
      >
        <Stack.Screen name="dashboard" options={{ title: 'Your money' }} />
        <Stack.Screen name="plan" options={{ title: 'Your plan' }} />
        <Stack.Screen name="what-if" options={{ title: 'Try a change' }} />
        <Stack.Screen name="goal" options={{ title: 'Goal' }} />
        <Stack.Screen name="transactions" options={{ title: 'Activity' }} />
        <Stack.Screen name="balances" options={{ title: 'Balances' }} />
        <Stack.Screen
          name="add-transaction"
          options={{ title: 'Add activity' }}
        />
        <Stack.Screen
          name="import-transactions"
          options={{ title: 'Import activity' }}
        />
        <Stack.Screen name="alerts" options={{ title: 'Alerts' }} />
        <Stack.Screen name="account" options={{ title: 'Account' }} />
      </Stack>
    </>
  );
}
