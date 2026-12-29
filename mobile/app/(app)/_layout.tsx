import React from 'react';
import { Stack, usePathname, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LineIcon, type LineIconName } from '../../src/components/line-icon';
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
      <LineIcon
        name="logout"
        size={17}
        color={steadTheme.navy}
        strokeWidth={1.9}
      />
      <Text style={styles.logoutText}>Logout</Text>
    </Pressable>
  );
};

const HeaderBack = () => {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Back"
      onPress={() => router.back()}
      style={styles.back}
    >
      <LineIcon
        name="back"
        size={22}
        color={steadTheme.navy}
        strokeWidth={2.2}
      />
    </Pressable>
  );
};

const NAV: {
  href:
    | '/(app)/dashboard'
    | '/(app)/plan'
    | '/(app)/goal'
    | '/(app)/transactions'
    | '/(app)/alerts';
  id: string;
  label: string;
  match: string;
  icon: LineIconName;
}[] = [
  {
    href: '/(app)/dashboard',
    id: 'nav-dashboard',
    label: 'Money',
    match: '/dashboard',
    icon: 'wallet',
  },
  {
    href: '/(app)/plan',
    id: 'nav-plan',
    label: 'Plan',
    match: '/plan',
    icon: 'cal',
  },
  {
    href: '/(app)/goal',
    id: 'nav-goal',
    label: 'Goal',
    match: '/goal',
    icon: 'target',
  },
  {
    href: '/(app)/transactions',
    id: 'nav-activity',
    label: 'Activity',
    match: '/transactions',
    icon: 'activity',
  },
  {
    href: '/(app)/alerts',
    id: 'nav-alerts',
    label: 'Alerts',
    match: '/alerts',
    icon: 'bell',
  },
];

const TopBar = () => {
  const router = useRouter();
  return (
    <SafeAreaView edges={['top']} style={styles.topSafe}>
      <View style={styles.topRow}>
        <View style={styles.brandRow}>
          <View style={styles.mark}>
            <LineIcon
              name="shield"
              size={19}
              color={steadTheme.white}
              strokeWidth={1.9}
            />
          </View>
          <Text style={styles.brand}>stead</Text>
        </View>
        <View style={styles.topActions}>
          <LogoutButton />
          <Pressable
            testID="nav-account"
            accessibilityRole="button"
            accessibilityLabel="Account"
            onPress={() => router.push('/(app)/account')}
            style={styles.avatar}
          >
            <Text style={styles.avatarText}>S</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
};

const BottomNav = () => {
  const pathname = usePathname();
  const router = useRouter();
  return (
    <SafeAreaView edges={['bottom']} style={styles.bottomSafe}>
      <View style={styles.bottomRow}>
        {NAV.map((item) => {
          const active =
            pathname === item.match ||
            pathname.endsWith(item.match) ||
            (item.match === '/dashboard' &&
              (pathname.includes('what-if') || pathname.includes('recover')));
          const color = active ? steadTheme.white : '#c5ddd9';
          return (
            <Pressable
              key={item.id}
              testID={item.id}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              accessibilityState={{ selected: active }}
              onPress={() => router.push(item.href)}
              style={StyleSheet.flatten([
                styles.navItem,
                active && styles.navItemActive,
              ])}
            >
              <LineIcon
                name={item.icon}
                size={22}
                color={color}
                strokeWidth={active ? 2.2 : 1.8}
              />
              <Text
                style={StyleSheet.flatten([
                  styles.navLabel,
                  active && styles.navLabelActive,
                ])}
              >
                {item.label}
              </Text>
            </Pressable>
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
          <Stack.Screen
            name="dashboard"
            options={{ title: 'Money', headerShown: false }}
          />
          <Stack.Screen
            name="plan"
            options={{ title: 'Plan', headerShown: false }}
          />
          <Stack.Screen
            name="what-if"
            options={{
              title: '',
              headerBackVisible: false,
              headerLeft: () => <HeaderBack />,
            }}
          />
          <Stack.Screen
            name="recover"
            options={{
              title: '',
              headerBackVisible: false,
              headerLeft: () => <HeaderBack />,
            }}
          />
          <Stack.Screen
            name="goal"
            options={{ title: 'Goal', headerShown: false }}
          />
          <Stack.Screen
            name="transactions"
            options={{ title: 'Activity', headerShown: false }}
          />
          <Stack.Screen name="balances" options={{ title: 'Balances' }} />
          <Stack.Screen
            name="add-transaction"
            options={{ title: 'Add activity' }}
          />
          <Stack.Screen
            name="import-transactions"
            options={{ title: 'Import activity' }}
          />
          <Stack.Screen
            name="alerts"
            options={{ title: 'Alerts', headerShown: false }}
          />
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
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mark: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: steadTheme.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brand: {
    color: '#26251f',
    fontWeight: '800',
    fontSize: 20,
    letterSpacing: -0.6,
  },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logout: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: steadTheme.navy,
    backgroundColor: 'transparent',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  logoutText: { color: steadTheme.navy, fontWeight: '700', fontSize: 15 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: steadTheme.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: steadTheme.white, fontWeight: '700', fontSize: 15 },
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: steadTheme.mist,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomSafe: {
    backgroundColor: steadTheme.paper,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  bottomRow: {
    minHeight: 60,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 30,
    backgroundColor: steadTheme.navy,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  navItem: {
    flex: 1,
    minHeight: 48,
    marginHorizontal: 2,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  navItemActive: { backgroundColor: 'rgba(255,255,255,0.15)' },
  navLabel: { color: '#c5ddd9', fontWeight: '700', fontSize: 12 },
  navLabelActive: { color: steadTheme.white, fontWeight: '800' },
});
