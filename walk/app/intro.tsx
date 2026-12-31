import { useRouter } from 'expo-router';
import { Platform, View } from 'react-native';

import { SeasonLogo } from '@/features/landing/SeasonLogo';
import { useSettingsStore } from '@/features/settings/store';
import { colors, palette, spacing, themed, useTheme } from '@/theme';

import { Button, Icon, Screen, Text, type IconName } from '../src/ui';

const POINTS: { icon: IconName; tint: string; title: string; body: string }[] = [
  { icon: 'footprints', tint: palette.leaf, title: 'Your steps', body: 'Counted by themselves from now on, also while the screen is off or the app is closed. There is nothing to start.' },
  {
    icon: 'location',
    tint: palette.orange,
    title: 'Your location',
    body: 'Only when you record a route. ALLI Walk then records your location to draw it and measure its distance, also while the screen is off, from Start until Finish.',
  },
  { icon: 'password', tint: palette.blue, title: 'Only on this phone', body: `No account${Platform.OS === 'android' ? ' and no internet access' : ', and nothing is sent anywhere'}. You can erase everything at any time.` },
];

/** The first screen: says what is recorded, before the phone asks for any of it. */
export default function IntroScreen() {
  useTheme();
  const router = useRouter();
  const finish = useSettingsStore((s) => s.finishWalkthrough);
  return (
    <Screen
      plain
      footer={
        <>
          <Button label="Get started" onPress={finish} />
          <Button label="Privacy" variant="ghost" onPress={() => router.push('/privacy')} />
        </>
      }
    >
      <View style={styles.top}>
        <SeasonLogo size={72} />
        <Text variant="titleLarge" center>
          Every step counts.
        </Text>
        <Text variant="body" color={colors.textDim} center>
          Just walk. Your steps add up, your ring fills and your flame keeps burning.
        </Text>
      </View>
      <View style={styles.points}>
        {POINTS.map((p) => (
          <View key={p.title} style={styles.point}>
            <Icon name={p.icon} size={28} color={p.tint} />
            <View style={styles.words}>
              <Text variant="bodyStrong">{p.title}</Text>
              <Text variant="caption" color={colors.textDim}>
                {p.body}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </Screen>
  );
}

const styles = themed(() => ({
  top: { gap: spacing.md, paddingTop: spacing.xl },
  points: { gap: spacing.xl, marginTop: 32 },
  point: { flexDirection: 'row', gap: spacing.lg },
  words: { flex: 1, gap: 2 },
}));
