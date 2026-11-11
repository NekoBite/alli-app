import { useState } from 'react';
import { View } from 'react-native';

import { Button, Field, Text, toast } from '@/components';
import { useAuthStore } from '@/features/auth/store';
import { accountApi } from '@/services/api';
import { colors, spacing, themed } from '@/theme';

/** The server's rule (NIST 800-63B): length only, and not the email address. */
export function passwordProblem(password: string, email?: string | null): string | null {
  if (password.length < 8) return 'Use at least 8 characters';
  if (password.length > 128) return 'Use at most 128 characters';
  if (email && password.toLowerCase() === email.toLowerCase()) return 'Your password cannot be your email address';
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
        placeholder="At least 8 characters"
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
