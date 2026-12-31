import { Platform, View } from 'react-native';

import { colors, spacing, themed, useTheme } from '@/theme';

import { Screen, ScreenHeader, Text } from '../src/ui';

const ANDROID = Platform.OS === 'android';

const PARTS: { title: string; body: string }[] = [
  {
    title: 'What is recorded',
    body: `Your steps: ${
      ANDROID
        ? 'ALLI Walk counts them all day, also while it is closed, and keeps a total for each day. Android shows a notice while it counts, and you can turn that off in Settings. While the app is open it also feels your steps in the movement of the phone. To make up for steps it missed, it reads the step record that Google Play services keeps on the phone for up to ten days.'
        : 'your iPhone counts them by itself. ALLI Walk reads that count from the day you first open it, and keeps a total for each day.'
    } Your location: only when you record a route, from the moment you tap Start until you tap Finish or Pause. That goes on while the screen is off, and ${ANDROID ? 'a notification' : 'a mark at the top of the screen'} shows it.`,
  },
  { title: 'What it is for', body: 'To draw your route, and to show your steps, distance, time, pace and streak.' },
  {
    title: 'Where it is kept',
    body: `Only on this phone. ALLI Walk has no accounts, no ads and no tracking. ${ANDROID ? 'It does not have permission to use the internet, so it cannot send your steps or routes to us or to anyone else.' : 'It does not send your steps or routes to us or to anyone else.'}`,
  },
  {
    title: 'How to delete it',
    body: 'Open a walk to delete it, or use Settings, Erase everything. Uninstalling the app also removes it all. There is no copy to restore.',
  },
  { title: 'Permissions', body: `${ANDROID ? 'Physical activity' : 'Motion and fitness'} is asked for when you first open the app, and location when you first record a route. You can say no, or change your mind later in your phone’s settings; the app keeps working with less to show.` },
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
