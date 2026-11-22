import { useState } from 'react';
import { View } from 'react-native';

import { Burst, Button, Field, Screen, Text } from '@/components';
import { env, isAllirunApp } from '@/config/env';
import { useAuthStore } from '@/features/auth/store';
import { accountApi } from '@/services/api';
import { colors, spacing, themed, useTheme } from '@/theme';

const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;

/** A starting suggestion from the email: "somchai.r+run@gmail.com" → "somchai_r". The member can change it. */
function suggest(email: string | null | undefined): string {
  const local = (email ?? '').split('@')[0]?.split('+')[0] ?? '';
  const clean = local.replace(/[^A-Za-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 20);
  return clean.length >= 3 ? clean : '';
}

/**
 * After sign-up: the username, which is also the member's invite link (/r/<username>). Shown until one
 * is chosen, because without it there is no link to share and no QR code. Set once.
 */
export default function ChooseUsernameScreen() {
  useTheme();
  const user = useAuthStore((s) => s.user);
  const usernameDone = useAuthStore((s) => s.usernameDone);
  const [name, setName] = useState(() => suggest(user?.email));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid = USERNAME_RE.test(name.trim());

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const { username } = await accountApi.setUsername(name.trim());
      usernameDone(username);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Screen footer={<Button label="Save username" loading={busy} disabled={!valid} onPress={() => void save()} />}>
      <View style={styles.hero}>
        <Burst icon="addUser" size={88} />
        <Text variant="titleLarge" center>
          Choose your username
        </Text>
        <Text variant="subtitle" color={colors.textDim} center>
          It is your invite link and QR code. Friends who join through it are placed in your team.
        </Text>
      </View>
      <Field
        label="Username"
        icon="profile"
        value={name}
        onChangeText={(v) => setName(v.replace(/\s/g, ''))}
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus
        placeholder="somchai_runs"
        onSubmitEditing={() => valid && void save()}
        error={error ?? (name && !valid ? 'Letters, numbers and _ only, 3–20 characters' : null)}
      />
      <Text variant="caption" color={colors.textFaint} style={styles.preview}>
        {valid ? `Your link: ${linkHost()}/r/${name.trim()}` : '3–20 letters, numbers and _. It cannot be changed later.'}
      </Text>
    </Screen>
  );
}

/** The site this page is served from (the live site), the live site from the phone app, or the app's invite domain. */
function linkHost(): string {
  if (isAllirunApp) return env.apiUrl.replace(/^https?:\/\//, '');
  const loc = (globalThis as unknown as { location?: { host?: string } }).location;
  return loc?.host || 'alli.app';
}

const styles = themed(() => ({
  hero: { alignItems: 'center', gap: spacing.sm, marginTop: spacing.lg, marginBottom: spacing.xl },
  preview: { marginTop: spacing.sm },
}));
