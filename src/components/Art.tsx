import { useEffect, useState } from 'react';
import { Animated, Image, StyleSheet, type ImageStyle, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { brandMarks, confetti, rankBadges, tierMedals } from '@/assets/images';
import type { ShoeTier } from '@/features/run/shoes';
import { colors } from '@/theme';

/** The medal for a shoe tier. Decorative by default: the tier's name is always printed beside it. */
export function ShoeMedal({ tier, size = 44, style }: { tier: ShoeTier; size?: number; style?: StyleProp<ImageStyle> }) {
  return (
    <Image
      source={tierMedals[tier]}
      style={[{ width: size, height: size }, style]}
      resizeMode="contain"
    />
  );
}

/** The badge for a referral rank, level 1 … 10. Out-of-range levels clamp to the nearest badge. */
export function RankBadge({ level, size = 48, style }: { level: number; size?: number; style?: StyleProp<ImageStyle> }) {
  const index = Math.min(rankBadges.length, Math.max(1, Math.round(level))) - 1;
  return (
    <Image
      source={rankBadges[index]}
      style={[{ width: size, height: size }, style]}
      resizeMode="contain"
      accessibilityRole="image"
      accessibilityLabel={`Rank level ${index + 1}`}
    />
  );
}

/** A provider or network mark, sized to sit before a button label. */
export function BrandMark({ brand, size = 20 }: { brand: keyof typeof brandMarks | 'x'; size?: number }) {
  if (brand === 'x') {
    // The X mark is Simple Icons' CC0 path, drawn rather than shipped as a file.
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path
          d="M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z"
          fill={colors.text}
        />
      </Svg>
    );
  }
  const wide = brand === 'visa';
  return (
    <Image
      source={brandMarks[brand]}
      style={{ width: wide ? (size * 16) / 9 : size, height: size, borderRadius: wide ? 4 : size / 2 }}
      resizeMode="cover"
    />
  );
}

/**
 * Confetti that drops in once over whatever it is placed in. The parent needs `overflow: 'hidden'`
 * and a position; the confetti never takes touches.
 */
export function Confetti({ style }: { style?: StyleProp<ViewStyle> }) {
  const [drop] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.timing(drop, { toValue: 1, duration: 900, useNativeDriver: true }).start();
  }, [drop]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {
          // Stops short of opaque so the figure it falls over stays the loudest thing in the card.
          opacity: drop.interpolate({ inputRange: [0, 1], outputRange: [0, 0.55] }),
          transform: [{ translateY: drop.interpolate({ inputRange: [0, 1], outputRange: [-36, 0] }) }],
        },
        style,
      ]}
    >
      <Image source={confetti} style={styles.confetti} resizeMode="cover" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  confetti: { width: '100%', height: '100%' },
});
