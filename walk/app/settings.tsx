import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { THEME_OPTIONS, useSettingsStore } from '@/features/settings/store';
import { colors, spacing, themed, useTheme } from '@/theme';
import { showAlert } from '@/utils/alert';

import { setAllDay, useDailySteps } from '../src/daily';
import { stepCounter } from '../src/stepCounter';
import { useWalkStore } from '../src/store';
import { Button, Card, Chips, Screen, ScreenHeader, Text } from '../src/ui';

const COUNTING = [
  { value: 'all-day', label: 'All day' },
  { value: 'open', label: 'Only while open' },
] as const;

export default function SettingsScreen() {
  useTheme();
  const router = useRouter();
  const { themePreference, setThemePreference, load } = useSettingsStore();
  const eraseAll = useWalkStore((s) => s.eraseAll);
  const count = useWalkStore((s) => s.walks.length);
  const { allDay, last } = useDailySteps();

  const erase = () =>
    showAlert('Erase everything?', 'Every step, walk, route and setting is removed from this phone. There is no copy anywhere else, so they cannot be brought back.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Erase',
        style: 'destructive',
        onPress: () => {
          // The settings are read again afterwards, which leads back to the first screen.
          void eraseAll().then(load, () => showAlert('Could not erase', 'Please try again.'));
        },
      },
    ]);

  return (
    <Screen>
      <ScreenHeader title="Settings" back />
      <View style={styles.stack}>
        <Card style={styles.card}>
          <Text variant="heading">Appearance</Text>
          <Chips options={THEME_OPTIONS} value={themePreference} onChange={setThemePreference} />
        </Card>
        <Card style={styles.card}>
          <Text variant="heading">Count my steps</Text>
          {stepCounter.keepCounting ? <Chips options={COUNTING} value={allDay ? 'all-day' : 'open'} onChange={(v) => void setAllDay(v === 'all-day')} /> : null}
          <Text variant="caption" color={colors.textDim}>
            {!stepCounter.keepCounting
              ? 'Your phone counts them by itself, also while ALLI Walk is closed.'
              : allDay
                ? 'Also while the screen is off or the app is closed. Android shows a small notice.'
                : 'Steps you take while ALLI Walk is closed may be missed.'}
            {last ? ` Last heard from your phone at ${new Date(last.at).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit' })}.` : ''}
          </Text>
          <Button label="Step check" variant="secondary" onPress={() => router.push('/check')} />
        </Card>
        <Card style={styles.card}>
          <Text variant="heading">Your data</Text>
          <Text variant="caption" color={colors.textDim}>
            {count === 1 ? '1 walk is' : `${count} walks are`} kept on this phone, and nowhere else.
          </Text>
          <Button label="Privacy" variant="secondary" onPress={() => router.push('/privacy')} />
          <Button label="Erase everything" variant="danger" onPress={erase} />
        </Card>
      </View>
    </Screen>
  );
}

const styles = themed(() => ({
  stack: { gap: spacing.lg },
  card: { gap: spacing.md },
}));
