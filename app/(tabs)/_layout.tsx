import { Tabs } from 'expo-router';
import { type ComponentProps, useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeaderMark, Icon, Text, type IconName } from '@/components';
import { SeasonMark } from '@/features/landing/SeasonMark';
import { useReferralStore } from '@/features/referrals/store';
import { colors, fonts, themed, type, useTheme } from '@/theme';

/** The kit's menu bar: an outline icon when idle, the filled one when the tab is showing. */
const TABS: readonly { name: string; title: string; idle: IconName; active: IconName }[] = [
  { name: 'index', title: 'Home', idle: 'home', active: 'homeFill' },
  { name: 'run', title: 'Run', idle: 'run', active: 'run' },
  { name: 'garden', title: 'Garden', idle: 'garden', active: 'gardenFill' },
  { name: 'market', title: 'Market', idle: 'market', active: 'marketFill' },
  { name: 'wallet', title: 'Wallet', idle: 'wallet', active: 'walletFill' },
];

type MenuBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

/**
 * Drawn by hand rather than styled through the navigator's options, so its measurements are the
 * kit's (24 pt icon, 10 pt label, 8 pt above) on every platform.
 */
function MenuBar({ state, navigation }: MenuBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]} accessibilityRole="tablist">
      {state.routes.map((route, index) => {
        const tab = TABS.find((t) => t.name === route.name);
        if (!tab) return null;
        const focused = state.index === index;
        // Idle labels use the faint text colour, not the kit's #9E9E9E: on a white bar that is 2.7:1.
        const tint = focused ? colors.tabActive : colors.textFaint;
        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
        };
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityLabel={tab.title}
            accessibilityState={{ selected: focused }}
            onPress={onPress}
            style={styles.item}
          >
            <Icon name={focused ? tab.active : tab.idle} size={24} color={tint} />
            <Text style={[type.tab, focused && { fontFamily: fonts.bold }]} color={tint}>
              {tab.title}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function TabsLayout() {
  useTheme();
  // The commission rates in force, so every banner and screen quotes what the server pays.
  useEffect(() => {
    void useReferralStore.getState().loadRates();
  }, []);
  return (
    <HeaderMark.Provider value={<SeasonMark size={28} />}>
      <Tabs
        tabBar={(props) => <MenuBar {...props} />}
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }}
      >
        {TABS.map((tab) => (
          <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.title }} />
        ))}
      </Tabs>
    </HeaderMark.Provider>
  );
}

const styles = themed(() => ({
  bar: {
    flexDirection: 'row',
    paddingTop: 8,
    paddingHorizontal: 8,
    backgroundColor: colors.menuBar,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  item: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: 2 },
}));
