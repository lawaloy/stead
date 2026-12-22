import React from 'react';
import { Link, Stack, usePathname, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../src/lib/auth-state';
import { steadTheme } from '../../src/theme';

const LogoutButton = () => {
  const { logout } = useAuth();
  const router = useRouter();

  return (
    <Pressable
      testID="app-logout"
      accessibilityRole="button"
      accessibilityLabel="Logout"
      onPress={async () => {
        await logout();
        router.replace('/(auth)/request-otp');
      }}
      style={styles.logout}
    >
      <Text style={styles.logoutText}>Logout</Text>
    </Pressable>
  );
};

const NAV = [
  {
    href: '/(app)/dashboard',
    id: 'nav-dashboard',
    label: 'Money',
    match: '/dashboard',
  },
  { href: '/(app)/plan', id: 'nav-plan', label: 'Plan', match: '/plan' },
  { href: '/(app)/goal', id: 'nav-goal', label: 'Goal', match: '/goal' },
  {
    href: '/(app)/transactions',
    id: 'nav-activity',
    label: 'Activity',
    match: '/transactions',
  },
  {
    href: '/(app)/alerts',
    id: 'nav-alerts',
    label: 'Alerts',
    match: '/alerts',
  },
  {
    href: '/(app)/account',
    id: 'nav-account',
    label: 'Account',
    match: '/account',
  },
] as const;

const TopNav = () => {
  const pathname = usePathname();
  return (
    <SafeAreaView edges={['top']} style={styles.navSafe}>
      <View style={styles.navBlock}>
        <View style={styles.navRow}>
          <Text style={styles.brand}>Stead</Text>
          <LogoutButton />
        </View>
        <View style={styles.navLinks}>
          {NAV.map((item) => {
            const active =
              pathname === item.match ||
              pathname.endsWith(item.match) ||
              (item.match === '/dashboard' && pathname.includes('what-if'));
            return (
              <Link
                key={item.id}
                href={item.href}
                testID={item.id}
                style={StyleSheet.flatten([
                  styles.navItem,
                  active && styles.navItemActive,
                ])}
              >
                <Text
                  style={StyleSheet.flatten([
                    styles.navLabel,
                    active && styles.navLabelActive,
                  ])}
                >
                  {item.label}
                </Text>
              </Link>
            );
          })}
        </View>
      </View>
    </SafeAreaView>
  );
};

export default function AppLayout() {
  return (
    <>
      <TopNav />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: steadTheme.paper },
          headerShadowVisible: false,
          headerTintColor: steadTheme.navy,
          headerTitleStyle: { fontWeight: '700', color: steadTheme.navyDeep },
          contentStyle: { backgroundColor: steadTheme.paper },
        }}
      >
        <Stack.Screen name="dashboard" options={{ headerShown: false }} />
        <Stack.Screen
          name="plan"
          options={{ title: '', headerBackTitle: 'Money' }}
        />
        <Stack.Screen
          name="what-if"
          options={{ title: '', headerBackTitle: 'Money' }}
        />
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

const styles = StyleSheet.create({
  navSafe: { backgroundColor: steadTheme.navyDeep },
  brand: {
    color: steadTheme.white,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginRight: 4,
  },
  navBlock: { paddingHorizontal: 12, paddingBottom: 8, gap: 6 },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
  },
  navLinks: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  navItem: {
    minHeight: 36,
    paddingHorizontal: 6,
    borderRadius: 8,
    justifyContent: 'center',
  },
  navItemActive: { backgroundColor: '#1d3b63' },
  navLabel: { color: '#c5d2e6', fontWeight: '700', fontSize: 12 },
  navLabelActive: { color: steadTheme.white },
  logout: {
    minHeight: 36,
    paddingHorizontal: 8,
    justifyContent: 'center',
  },
  logoutText: { color: '#c5d2e6', fontWeight: '700', fontSize: 13 },
});
