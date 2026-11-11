import { View } from 'react-native';

import { Button, Logo, Screen, Text } from '@/components';
import { PasswordForm } from '@/features/account/PasswordForm';
import { useAuthStore } from '@/features/auth/store';
import { colors, spacing, themed, useTheme } from '@/theme';

/**
 * Shown straight after a code sign-in for an account with no password yet (a new member, or one made
 * before passwords existed): choose one now, so the next sign-in is email and password.
 */
export default function SetPasswordScreen() {
  useTheme();
  const passwordDone = useAuthStore((s) => s.passwordDone);
  return (
    <Screen plain>
      <View style={styles.top}>
        <Logo size={64} />
        <Text variant="titleLarge" center>
          Choose a password
        </Text>
        <Text variant="subtitle" color={colors.textDim} center>
          From now on you sign in with your email and this password. The emailed code stays your way back in if you
          forget it.
        </Text>
      </View>
      <PasswordForm replacing={false} onDone={() => undefined} />
      <Button label="Later" variant="ghost" onPress={passwordDone} style={styles.later} />
    </Screen>
  );
}

const styles = themed(() => ({
  top: { alignItems: 'center', gap: spacing.md, marginTop: spacing.xxl, marginBottom: spacing.xxl },
  later: { marginTop: spacing.md },
}));
