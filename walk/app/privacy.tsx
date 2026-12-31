import { View } from 'react-native';

import { colors, spacing, themed, useTheme } from '@/theme';

import { Screen, ScreenHeader, Text } from '../src/ui';

const PARTS: { title: string; body: string }[] = [
  {
    title: 'What is recorded',
    body: 'From the moment you tap Start until you tap Finish or Pause, ALLI Walk records your location and the steps your phone counts. It goes on while the screen is off, and a notification shows that it is recording. Nothing is recorded at any other time.',
  },
  { title: 'What it is for', body: 'To draw your route, and to show your steps, distance, time, pace and streak.' },
  {
    title: 'Where it is kept',
    body: 'Only on this phone. ALLI Walk has no accounts, no ads and no tracking, and on Android it does not have permission to use the internet, so it cannot send your walks to us or to anyone else.',
  },
  {
    title: 'How to delete it',
    body: 'Open a walk to delete it, or use Settings, Erase everything. Uninstalling the app also removes it all. There is no copy to restore.',
  },
  { title: 'Permissions', body: 'Location and physical activity are asked for when you first record. You can say no, or change your mind later in your phone’s settings; the app keeps working with less to show.' },
];

export default function PrivacyScreen() {
  useTheme();
  return (
    <Screen plain>
      <ScreenHeader title="Privacy" back />
      <View style={styles.stack}>
        {PARTS.map((p) => (
          <View key={p.title} style={styles.part}>
            <Text variant="heading">{p.title}</Text>
            <Text variant="body" color={colors.textDim}>
              {p.body}
            </Text>
          </View>
        ))}
      </View>
    </Screen>
  );
}

const styles = themed(() => ({
  stack: { gap: spacing.xl },
  part: { gap: spacing.xs },
}));
