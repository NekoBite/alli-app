import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Icon, Logo, Text, type IconName } from '@/components';
import { Runners } from '@/components/Runners';
import { colors, radius, spacing, themed, useTheme } from '@/theme';

const POINTS: { icon: IconName; label: string }[] = [
  { icon: 'footprints', label: 'Walk daily' },
  { icon: 'star', label: 'Earn ALLI' },
  { icon: 'users', label: 'Build a team' },
];

/**
 * The front page, for every signed-out visitor: two ALLI runners on the brand colour, a line about what ALLI is,
 * then Get started (create an account) or Sign in.
 */
export default function WelcomeScreen() {
  useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { width } = useWindowDimensions();
  // The pair fills whatever height the stage has left (measured), and stops growing on a desktop browser.
  const [room, setRoom] = useState(0);
  const art = Math.max(120, Math.min(width - spacing.gutter * 2, 320, (room * 300) / 340));
  const go = (mode: 'signup' | 'signin') => router.push({ pathname: '/sign-in', params: { mode } });

  return (
    <View style={styles.root}>
      <View style={[styles.stage, { paddingTop: insets.top + spacing.lg }]}>
        <View style={styles.brand}>
          <Logo size={32} inverse />
          <Text variant="heading" color={colors.onPrimary}>
            ALLI
          </Text>
        </View>
        <View style={styles.art} onLayout={(e) => setRoom(e.nativeEvent.layout.height)}>
          {room > 0 ? <Runners width={art} /> : null}
        </View>
      </View>

      <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.xl }]}>
        <View style={styles.inner}>
          <View style={styles.copy}>
            <Text variant="title" center>
              Walk. Earn. Grow together.
            </Text>
            <Text variant="body" center color={colors.textDim}>
              Earn stars for your steps, swap them for ALLI, and build your team.
            </Text>
          </View>
          <View style={styles.points}>
            {POINTS.map((p) => (
              <View key={p.label} style={styles.point}>
                <View style={styles.pointIcon}>
                  <Icon name={p.icon} size={20} color={colors.accent} />
                </View>
                <Text variant="caption" center color={colors.textDim} numberOfLines={1}>
                  {p.label}
                </Text>
              </View>
            ))}
          </View>
          <View style={styles.actions}>
            <Button label="Sign in" variant="secondary" onPress={() => go('signin')} style={styles.flex} />
            <Button label="Get started" onPress={() => go('signup')} style={styles.flex} />
          </View>
          <Text variant="caption" center color={colors.textFaint}>
            On AURA RUN before? Bring your team and progress over after you sign up.
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = themed(() => ({
  root: { flex: 1, backgroundColor: colors.primary },
  stage: { flex: 1, alignItems: 'center', gap: spacing.md, overflow: 'hidden' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  art: { flex: 1, alignSelf: 'stretch', justifyContent: 'flex-end', alignItems: 'center', marginBottom: -spacing.lg },
  sheet: {
    backgroundColor: colors.bgPlain,
    borderTopLeftRadius: radius.xl * 2,
    borderTopRightRadius: radius.xl * 2,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.xl,
  },
  flex: { flex: 1 },
  inner: { gap: spacing.lg, width: '100%', maxWidth: 480, alignSelf: 'center' },
  copy: { gap: spacing.sm },
  points: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  point: { flex: 1, alignItems: 'center', gap: spacing.xs },
  pointIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: { flexDirection: 'row', gap: spacing.md },
}));
