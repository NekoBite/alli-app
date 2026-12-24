import { useIsFocused } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Icon, Text } from '@/components';
import { colors, radius, spacing, themed, useTheme } from '@/theme';

import { Particles, StringLights } from './Decor';
import { Scene } from './Scene';
import { useSeason } from './useSeason';

/** Taller on a wide window, so the sky is not cropped away. */
const pictureHeight = (width: number) => Math.round(Math.min(260, Math.max(128, width * 0.2)));

/** The season's greeting on the Run tab: its animated picture with the greeting and message under it. Nothing outside a theme. */
export function SeasonCard() {
  const { scheme } = useTheme();
  const { theme } = useSeason();
  const focused = useIsFocused();
  const [width, setWidth] = useState(0);
  if (!theme) return null;
  const { picture, text } = theme;
  const height = pictureHeight(width);
  return (
    <View style={styles.card} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={[styles.picture, { height }]}>
        <Scene picture={picture} width={width} height={height} active={focused} />
        <Particles spec={picture.particles} width={width} height={height} active={focused} count={10} />
        <StringLights width={width} bulbs={picture.lights} active={focused} />
      </View>
      <View style={styles.words}>
        <View style={styles.title}>
          <Icon name={theme.icon} size={18} color={theme.iconColor} />
          <Text variant="heading" color={picture.accent[scheme === 'dark' ? 'dark' : 'light']} style={styles.flex}>
            {text.greeting}
          </Text>
        </View>
        <Text variant="caption" color={colors.textDim}>
          {text.message}
        </Text>
      </View>
    </View>
  );
}

const styles = themed(() => ({
  card: { borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface },
  picture: { overflow: 'hidden' },
  words: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: 2 },
  title: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
}));
