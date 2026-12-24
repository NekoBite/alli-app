import { useIsFocused } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { View } from 'react-native';

import { Card, Icon, Text } from '@/components';
import { Particles, StringLights } from '@/features/landing/Decor';
import { Scene } from '@/features/landing/Scene';
import type { Picture } from '@/features/landing/scenes';
import { useSeason } from '@/features/landing/useSeason';
import { colors, radius, spacing, themed, useTheme } from '@/theme';

import { StepRing } from './StepRing';

/** What rains on the ring once the day's goal is reached. */
const PARTY: Picture['particles'] = { sprites: ['confettiA', 'stargold', 'confettiB', 'twinklegold', 'confettiC'], size: [9, 17], spin: true };

const RING = 280;
/** In a season the ring is smaller, so the picture's characters stand beside and under it. */
const THEMED = { ring: 236, height: 344, top: 32 };

/**
 * Today's step counter. In a season its ring stands as a round window in the theme's animated picture, with the season's
 * greeting and message under it; outside one it is a plain card. `button` sits in the ring's gap, `children` under it.
 */
export function StepCard({ steps, goal, button, children }: { steps: number; goal: number; button: ReactNode; children?: ReactNode }) {
  const { scheme } = useTheme();
  const { theme } = useSeason();
  const focused = useIsFocused();
  const [width, setWidth] = useState(0);
  const height = theme ? THEMED.height : RING + 44;
  const reached = goal > 0 && steps >= goal;
  const ring = (
    <StepRing steps={steps} goal={goal} size={theme ? THEMED.ring : RING} theme={theme} active={focused}>
      {button}
    </StepRing>
  );

  if (!theme) {
    return (
      <Card style={styles.plain}>
        {reached ? <Particles spec={PARTY} width={RING} height={height} active={focused} count={14} /> : null}
        {ring}
        {children}
      </Card>
    );
  }
  const { picture, text } = theme;
  return (
    <View style={styles.card} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={[styles.window, { height }]}>
        <Scene picture={picture} width={width} height={height} active={focused} cast={0.62} style={styles.under} />
        <Particles spec={reached ? PARTY : picture.particles} width={width} height={height} active={focused} count={reached ? 26 : 16} />
        <StringLights width={width} bulbs={picture.lights} active={focused} />
        <View style={styles.disc}>{ring}</View>
      </View>
      <View style={styles.words}>
        {children}
        <View style={styles.title}>
          <Icon name={theme.icon} size={18} color={theme.iconColor} />
          <Text variant="heading" color={picture.accent[scheme === 'dark' ? 'dark' : 'light']} style={styles.shrink}>
            {text.greeting}
          </Text>
        </View>
        <Text variant="caption" color={colors.textDim} center>
          {text.message}
        </Text>
      </View>
    </View>
  );
}

const styles = themed(() => ({
  plain: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl, overflow: 'hidden' },
  card: { borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface },
  window: { alignItems: 'center', paddingTop: THEMED.top, overflow: 'hidden' },
  under: { position: 'absolute', left: 0, top: 0 },
  // Opaque: the count has to read on any sky.
  disc: { borderRadius: RING, backgroundColor: colors.surface, boxShadow: '0 6px 24px rgba(0, 0, 0, 0.28)' },
  words: { alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.lg, paddingVertical: spacing.lg },
  title: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  shrink: { flexShrink: 1 },
}));
