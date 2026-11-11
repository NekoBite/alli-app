import { Tabs } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components';
import { useReferralStore } from '@/features/referrals/store';
import { colors, type, useTheme } from '@/theme';

/** The kit's menu bar: an outline icon when idle, the filled one when the tab is showing. */
const TABS: readonly { name: string; title: string; idle: IconName; active: IconName }[] = [
  { name: 'index', title: 'Today', idle: 'home', active: 'homeFill' },
  { name: 'run', title: 'Run', idle: 'run', active: 'run' },
  { name: 'garden', title: 'Garden', idle: 'garden', active: 'gardenFill' },
  { name: 'market', title: 'Market', idle: 'market', active: 'marketFill' },
  { name: 'wallet', title: 'Wallet', idle: 'wallet', active: 'walletFill' },
];

export default function TabsLayout() {
  useTheme();
  const insets = useSafeAreaInsets();
  // The commission rates in force, so every banner and screen quotes what the server pays.
  useEffect(() => {
    void useReferralStore.getState().loadRates();
  }, []);
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colors.menuBar,
          borderTopColor: colors.border,
          borderTopWidth: StyleSheet.hairlineWidth,
          height: 58 + Math.max(insets.bottom, 8),
          paddingTop: 8,
          paddingBottom: Math.max(insets.bottom, 8),
        },
        tabBarLabelPosition: 'below-icon',
        tabBarActiveTintColor: colors.tabActive,
        tabBarInactiveTintColor: colors.placeholder,
        tabBarLabelStyle: { ...type.tab, marginTop: 2 },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            tabBarIcon: ({ focused }) => (
              <Icon name={focused ? tab.active : tab.idle} size={24} color={focused ? colors.tabActive : colors.placeholder} />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
