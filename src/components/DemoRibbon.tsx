import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { env } from '@/config/env';
import { colors, radius, themed, useTheme } from '@/theme';
import { Text } from './Text';

/**
 * The investor demo runs on sample data. This tag sits over every screen so a balance in it is never
 * read as anyone's real money. It takes no touches.
 */
export function DemoRibbon() {
  useTheme();
  const insets = useSafeAreaInsets();
  if (!env.demo) return null;
  return (
    <View pointerEvents="none" style={[styles.wrap, { top: insets.top + 6 }]} accessibilityRole="text" accessibilityLabel="Demo with sample data">
      <View style={styles.tag}>
        <Text variant="label" color={colors.onPrimary} style={styles.text}>
          DEMO · sample data
        </Text>
      </View>
    </View>
  );
}

const styles = themed(() => ({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 1000 },
  tag: { backgroundColor: colors.warn, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 2, opacity: 0.92 },
  text: { fontWeight: '700', letterSpacing: 0.6 },
}));
