import { useRouter } from 'expo-router';
import { goBack } from '@/utils/back';
import { View } from 'react-native';

import { Screen, ScreenHeader, Text } from '@/components';
import { PasswordForm } from '@/features/account/PasswordForm';
import { useAuthStore } from '@/features/auth/store';
import { colors, spacing, themed, useTheme } from '@/theme';

/** Account › Password: choose one, or change it after signing in with a fresh emailed code. */
export default function PasswordScreen() {
  useTheme();
  const router = useRouter();
  const hasPassword = useAuthStore((s) => s.user?.hasPassword === true);
  return (
    <Screen>
      <ScreenHeader title="Password" back />
      <View style={styles.stack}>
        <Text variant="body" color={colors.textDim}>
          After your first emailed code, you sign in with your email and this password. Forgot it? Sign in with a code
          and set a new one here.
        </Text>
        <PasswordForm replacing={hasPassword} onDone={() => goBack(router)} />
      </View>
    </Screen>
  );
}

const styles = themed(() => ({
  stack: { gap: spacing.xl },
}));
