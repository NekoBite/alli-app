import { useState } from 'react';
import { View } from 'react-native';

import { Button, Field, Text, toast } from '@/components';
import { useAuthStore } from '@/features/auth/store';
import { accountApi } from '@/services/api';
import { colors, spacing, themed } from '@/theme';

/**
 * The server's rules, word for word (`src/lib/password.js` on ALLIAPP-Current): at least 8 characters, a letter and a
 * number, not one of the passwords that fill every breach list, not one repeated character, and not the member's own
 * email. Kept in step by hand, so the field shows the reason as it is typed instead of the member learning it from a
 * refusal after saving.
 */
const WEAK = new Set([
  'password', 'password1', 'password12', 'password123', 'passw0rd', 'p@ssw0rd', 'p@ssword',
  '12345678', '123456789', '1234567890', '87654321', '11111111', '00000000', 'abcd1234', 'abc12345',
  'qwertyui', 'qwerty123', 'qwertyuiop', 'asdfghjk', 'zxcvbnm1', '1qaz2wsx', 'iloveyou', 'letmein1',
  'welcome1', 'welcome123', 'admin123', 'administrator', 'football1', 'baseball1', 'sunshine1',
  'princess1', 'dragon123', 'monkey123', 'trustno1', 'superman1', 'batman123', 'starwars1',
  'alli1234', 'alliapp123', 'allirun123',
]);

export function passwordProblem(password: string, email?: string | null): string | null {
  if (!password) return 'Enter a password';
  if (password.length < 8) return 'Use at least 8 characters';
  if (password.length > 128) return 'Use at most 128 characters';
  if (!/[A-Za-z]/.test(password)) return 'Use at least one letter';
  if (!/[0-9]/.test(password)) return 'Use at least one number';
  const lower = password.toLowerCase();
  if (WEAK.has(lower)) return 'That password is too common. Choose another one.';
  if (/^(.)\1+$/.test(password)) return 'That password repeats one character. Choose another one.';
  const at = (email ?? '').indexOf('@');
  const local = at > 0 ? (email ?? '').slice(0, at).toLowerCase().replace(/[^a-z0-9]/g, '') : '';
  if (local.length >= 3 && (lower.includes(local) || local.includes(lower))) return 'Do not use your email address as your password';
  return null;
}

/**
 * Choose or change a password. A first password needs only this session. Replacing one needs a
 * session from an emailed code in the last 15 minutes ("forgot password"), so a stolen session
 * cannot lock the owner out; every other session is signed out when it changes.
 */
export function PasswordForm({ onDone, replacing }: { onDone: () => void; replacing: boolean }) {
  const user = useAuthStore((s) => s.user);
  const passwordDone = useAuthStore((s) => s.passwordDone);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const problem = password ? passwordProblem(password, user?.email) : null;
  const mismatch = confirm.length > 0 && confirm !== password;

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await accountApi.setPassword(password);
      passwordDone();
      toast(replacing ? 'Password changed. Other devices were signed out.' : 'Password saved');
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.stack}>
      {replacing ? (
        <Text variant="caption" color={colors.textDim}>
          To change your password, sign out and sign back in with an emailed code first, then come here within 15 minutes.
        </Text>
      ) : null}
      <Field
        label="Password"
        icon="password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry={!show}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="new-password"
        textContentType="newPassword"
        placeholder="8+ characters, with a letter and a number"
        error={problem}
        right={<Button label={show ? 'Hide' : 'Show'} variant="ghost" size="sm" onPress={() => setShow((v) => !v)} />}
      />
      <Field
        label="Confirm password"
        icon="password"
        value={confirm}
        onChangeText={setConfirm}
        secureTextEntry={!show}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="new-password"
        textContentType="newPassword"
        error={mismatch ? 'The passwords do not match' : error}
      />
      <Button
        label={replacing ? 'Change password' : 'Save password'}
        loading={busy}
        disabled={!password || !!problem || confirm !== password}
        onPress={() => void save()}
      />
    </View>
  );
}

const styles = themed(() => ({
  stack: { gap: spacing.lg },
}));
