import { Tabs } from 'expo-router';
import { type ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SeasonMark } from '@/features/landing/SeasonMark';
import { colors, fonts, themed, type, useTheme } from '@/theme';

import { HeaderMark, Icon, Text, type IconName } from '../../src/ui';

const TABS: readonly { name: string; title: string; idle: IconName; active: IconName }[] = [
  { name: 'index', title: 'Today', idle: 'home', active: 'homeFill' },
  { name: 'walks', title: 'Walks', idle: 'run', active: 'run' },
];

type MenuBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

function MenuBar({ state, navigation }: MenuBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]} accessibilityRole="tablist">
      {state.routes.map((route, index) => {
        const tab = TABS.find((t) => t.name === route.name);
        if (!tab) return null;
        const focused = state.index === index;
        const tint = focused ? colors.tabActive : colors.textFaint;
        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
        };
        return (
          <Pressable key={route.key} accessibilityRole="tab" accessibilityLabel={tab.title} accessibilityState={{ selected: focused }} onPress={onPress} style={styles.item}>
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
  return (
    <HeaderMark.Provider value={<SeasonMark size={28} />}>
      <Tabs tabBar={(props) => <MenuBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }}>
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
