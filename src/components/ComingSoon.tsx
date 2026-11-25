import { router } from 'expo-router';
import { createContext, useContext, type ComponentType, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { isAllirun } from '@/config/env';
import { colors, radius, spacing, themed, useTheme } from '@/theme';
import { Burst } from './Burst';
import { Button } from './Button';
import { Card } from './Card';
import { Pill } from './Pill';
import { Text } from './Text';

/**
 * The live ALLI APP site serves the whole app, but its back end does not run every feature yet.
 * Those features keep their designed screen, drawn from sample data, behind this cover: blurred so
 * no sample number can be read as the member's own, and untouchable so nothing can be bought or
 * changed. Outside the live site (the native app, the demo) the cover is not there at all.
 */

const InPreview = createContext(false);

/**
 * True inside a "Coming soon" preview. Anything expensive that nobody can see clearly behind the blur
 * skips its work there: the garden scene on the web, for one, would otherwise download CanvasKit (8 MB).
 */
export function useInPreview() {
  return useContext(InPreview);
}

/** Blurred and inert. Hidden from screen readers too: the cover says what it is. */
function Preview({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <InPreview.Provider value>
      <View
        pointerEvents="none"
        aria-hidden
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        style={[styles.preview, style]}
      >
        {children}
      </View>
    </InPreview.Provider>
  );
}

/** A card, row or section on an otherwise live screen (the Garden card on Today). */
export function SoonCover({ children, label = 'Coming soon', style }: { children: ReactNode; label?: string; style?: StyleProp<ViewStyle> }) {
  useTheme();
  if (!isAllirun) return <>{children}</>;
  return (
    <View style={[styles.wrap, style]}>
      <Preview>{children}</Preview>
      <View style={[StyleSheet.absoluteFill, styles.center]} accessibilityRole="text" accessibilityLabel={label}>
        <Pill label={label} color={colors.accent} filled style={styles.pill} />
      </View>
    </View>
  );
}

type SoonOptions = {
  /** "Garden", "Marketplace"… */
  title: string;
  /** One or two sentences: what it will do. */
  blurb: string;
  /** Tabs have their own bar to leave by; pushed screens get a Back button. */
  tab?: boolean;
};

/** A whole screen. Wrap a route's default export: `export default comingSoon(GardenScreen, {...})`. */
export function comingSoon<P extends object>(Screen: ComponentType<P>, options: SoonOptions): ComponentType<P> {
  if (!isAllirun) return Screen;
  function SoonScreen(props: P) {
    useTheme();
    return (
      <View style={styles.screen}>
        <Preview style={styles.fill}>
          <Screen {...props} />
        </Preview>
        <View style={[StyleSheet.absoluteFill, styles.center, styles.pad]}>
          <Card style={styles.panel}>
            <Burst icon="star" size={72} />
            <Pill label="Coming soon" color={colors.accent} filled style={styles.pillCenter} />
            <Text variant="title" center>
              {options.title}
            </Text>
            <Text variant="body" color={colors.textDim} center>
              {options.blurb}
            </Text>
            <Text variant="caption" color={colors.textFaint} center>
              This is a preview of the design. It goes live on this site and in the app when it launches.
            </Text>
            {options.tab ? (
              <Button label="Back to Today" variant="secondary" onPress={() => router.replace('/(tabs)')} />
            ) : (
              <Button
                label="Back"
                variant="secondary"
                onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
              />
            )}
          </Card>
        </View>
      </View>
    );
  }
  SoonScreen.displayName = `ComingSoon(${Screen.displayName ?? Screen.name ?? 'Screen'})`;
  return SoonScreen;
}

const styles = themed(() => ({
  wrap: { position: 'relative' },
  // The web is the only place the cover appears, and react-native-web passes a CSS filter string
  // straight through (the array form is not translated). Strong enough that no figure can be read.
  preview: { filter: 'blur(9px)', opacity: 0.5 } as ViewStyle,
  fill: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.bg },
  center: { alignItems: 'center', justifyContent: 'center' },
  pad: { padding: spacing.lg },
  pill: { alignSelf: 'center' },
  pillCenter: { alignSelf: 'center' },
  panel: {
    width: '100%',
    maxWidth: 420,
    alignItems: 'stretch',
    gap: spacing.md,
    paddingVertical: spacing.xl,
    borderRadius: radius.lg,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
  },
}));
