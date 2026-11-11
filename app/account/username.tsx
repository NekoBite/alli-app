import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Field, Screen, ScreenHeader, Text, toast } from '@/components';
import { useAuthStore } from '@/features/auth/store';
import { accountApi } from '@/services/api';
import { colors, spacing, themed, useTheme } from '@/theme';

const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;

/**
 * Account › Username. Chosen once and never changed: it is the member's invite link
 * (alliapp.io/r/<username>), which friends may already have.
 */
export default function UsernameScreen() {
  useTheme();
  const refreshUser = useAuthStore((s) => s.refreshUser);
  const [current, setCurrent] = useState<string | null | undefined>(undefined);
  const [link, setLink] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    accountApi
      .get()
      .then((a) => {
        setCurrent(a.username);
        setLink(a.referralLink);
      })
      .catch((e: Error) => toast(e.message, 'error'));
  }, []);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await accountApi.setUsername(name.trim());
      const a = await accountApi.get();
      setCurrent(a.username);
      setLink(a.referralLink);
      void refreshUser();
      toast('Username saved');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <ScreenHeader title="Username" back />
      {current ? (
        <View style={styles.stack}>
          <Card style={styles.card}>
            <Text variant="caption" color={colors.textDim}>
              Your username
            </Text>
            <Text variant="title">{current}</Text>
            {link ? (
              <Text variant="caption" color={colors.textDim} selectable>
                {link}
              </Text>
            ) : null}
          </Card>
          {link ? (
            <Button
              label="Copy invite link"
              variant="outline"
              onPress={() => void Clipboard.setStringAsync(link).then(() => toast('Invite link copied'))}
            />
          ) : null}
          <Text variant="caption" color={colors.textFaint}>
            A username is set once and cannot be changed: it is the invite link your friends already have.
          </Text>
        </View>
      ) : current === null ? (
        <View style={styles.stack}>
          <Text variant="body" color={colors.textDim}>
            3–20 letters, numbers and _. It becomes your ALLI RUN invite link, and it cannot be changed later.
          </Text>
          <Field
            label="Username"
            icon="profile"
            value={name}
            onChangeText={setName}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="somchai_runs"
            error={error ?? (name && !USERNAME_RE.test(name.trim()) ? 'Letters, numbers and _ only, 3–20 characters' : null)}
          />
          <Button label="Save username" loading={busy} disabled={!USERNAME_RE.test(name.trim())} onPress={() => void save()} />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = themed(() => ({
  stack: { gap: spacing.lg },
  card: { gap: spacing.xs },
}));
