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

const TopBar = () => (
  <SafeAreaView edges={['top']} style={styles.topSafe}>
    <View style={styles.topRow}>
      <Text style={styles.brand}>stead</Text>
      <LogoutButton />
    </View>
  </SafeAreaView>
);

const BottomNav = () => {
  const pathname = usePathname();
  return (
    <SafeAreaView edges={['bottom']} style={styles.bottomSafe}>
      <View style={styles.bottomRow}>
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
    </SafeAreaView>
  );
};

export default function AppLayout() {
  return (
    <View style={styles.shell}>
      <TopBar />
      <View style={styles.stack}>
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: steadTheme.paper },
            headerShadowVisible: false,
            headerTintColor: steadTheme.ink,
            headerTitleStyle: { fontWeight: '700', color: steadTheme.ink },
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
      </View>
      <BottomNav />
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, backgroundColor: steadTheme.paper },
  stack: { flex: 1 },
  topSafe: { backgroundColor: steadTheme.paper },
  topRow: {
    minHeight: 48,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: {
    color: steadTheme.ink,
    fontWeight: '800',
    fontSize: 22,
    letterSpacing: -0.4,
  },
  logout: {
    minHeight: 36,
    paddingHorizontal: 4,
    justifyContent: 'center',
  },
  logoutText: { color: steadTheme.muted, fontWeight: '700', fontSize: 13 },
  bottomSafe: {
    backgroundColor: steadTheme.paper,
    borderTopWidth: 1,
    borderTopColor: steadTheme.line,
  },
  bottomRow: {
    minHeight: 56,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  navItem: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  navItemActive: { backgroundColor: 'transparent' },
  navLabel: { color: steadTheme.muted, fontWeight: '700', fontSize: 12 },
  navLabelActive: { color: steadTheme.clay, fontWeight: '800' },
});
