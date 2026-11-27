import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { Burst, Button, Screen, Text } from '@/components';
import { useAuthStore } from '@/features/auth/store';
import { LegacyAccountCard } from '@/features/legacy/LegacyAccountCard';
import { LegacyRequestForm } from '@/features/legacy/LegacyRequestForm';
import { WhatMoves } from '@/features/legacy/WhatMoves';
import { legacyApi, type LegacyStatus } from '@/services/api/legacy';
import { colors, spacing, themed, useTheme } from '@/theme';

type Step = 'loading' | 'match' | 'ask' | 'form' | 'moved' | 'sent' | 'error';

/**
 * The last onboarding step, shown once: "Were you an AURA RUN member?" (the site ALLI APP replaced).
 *  - An old account with this email: move it here (the sign-in code proved the email is theirs).
 *  - Another email, often one with no inbox: tell the ALLI team what they remember, and the team moves it.
 *  - New to ALLI: carry on. Account › Old AURA RUN account offers the same later.
 */
export default function LegacyOnboardingScreen() {
  useTheme();
  const legacyDone = useAuthStore((s) => s.legacyDone);
  const legacySkip = useAuthStore((s) => s.legacySkip);
  const [step, setStep] = useState<Step>('loading');
  const [status, setStatus] = useState<LegacyStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const apply = useCallback((s: LegacyStatus) => {
    setStatus(s);
    setStep(s.claimed ? 'moved' : s.match ? 'match' : 'ask');
  }, []);
  const failed = useCallback((e: unknown) => {
    setError((e as Error).message);
    setStep('error');
  }, []);
  useEffect(() => {
    let live = true;
    legacyApi.status().then(
      (s) => live && apply(s),
      (e) => live && failed(e),
    );
    return () => {
      live = false;
    };
  }, [apply, failed]);
  const load = () => {
    setStep('loading');
    legacyApi.status().then(apply, failed);
  };

  // "Skip" and "No, I am new to ALLI" both end the step for good; Account › Old AURA RUN account is still
  // there, so nothing is lost by carrying on.
  const skip = async () => {
    setBusy(true);
    await legacyApi.dismiss().catch(() => undefined);
    legacySkip();
  };

  const claim = async () => {
    setBusy(true);
    setError(null);
    try {
      const s = await legacyApi.claim();
      setStatus(s);
      setStep(s.claimed ? 'moved' : 'sent');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (step === 'loading') return <Screen>{null}</Screen>;

  if (step === 'error') {
    return (
      <Screen footer={<Button label="Skip for now" variant="secondary" onPress={() => void skip()} />}>
        <Hero icon="warning" title="We could not check for your old account" text={error ?? 'Please try again.'} />
        <Button label="Try again" onPress={load} />
      </Screen>
    );
  }

  if (step === 'moved' && status?.claimed) {
    const c = status.claimed;
    return (
      <Screen footer={<Button label="Continue" onPress={legacyDone} />}>
        <Hero icon="checkCircle" title="Welcome back" text="Your AURA RUN shoe is here, and your old team where they have joined ALLI APP. Old AURA RUN balances (ALLI and USDT) and the old wallet do not move: use your ALLI APP wallet." />
        <LegacyAccountCard account={c} title="Moved from AURA RUN" />
      </Screen>
    );
  }

  if (step === 'sent') {
    return (
      <Screen footer={<Button label="Continue" onPress={legacyDone} />}>
        <Hero icon="time" title="Our team is on it" text="We will check your old AURA RUN account and move it over. Follow it, and answer any questions, in Account › Old AURA RUN account. We will email you too." />
      </Screen>
    );
  }

  if (step === 'match' && status?.match) {
    const m = status.match;
    return (
      <Screen
        footer={
          <View style={styles.actions}>
            <Button label={m.movesNow ? 'Move it to this account' : 'Yes, this is mine'} loading={busy} onPress={() => void claim()} />
            <Button label="This is not my account" variant="secondary" disabled={busy} onPress={() => setStep('ask')} />
            <Button label="Skip" variant="ghost" disabled={busy} onPress={() => void skip()} />
          </View>
        }
      >
        <Hero icon="refresh" title="We found your AURA RUN account" text={m.movesNow ? 'It has the same email as this account. Move your team and your shoe over to ALLI APP.' : 'It has the same email as this account. Our team will check it and move your team and your shoe over.'} />
        <LegacyAccountCard account={m} />
        <WhatMoves freeMembershipDays={m.freeMembershipDays} />
        {error ? (
          <Text variant="caption" color={colors.danger} style={styles.error}>
            {error}
          </Text>
        ) : null}
      </Screen>
    );
  }

  if (step === 'form') {
    return (
      <Screen>
        <Hero icon="search" title="Find my AURA RUN account" text="Tell us what you remember. Our team will find your old account and move your team and your shoe here." />
        <LegacyRequestForm
          onDone={(s) => {
            setStatus(s);
            setStep('sent');
          }}
        />
        <Button label="Back" variant="ghost" onPress={() => setStep('ask')} style={styles.back} />
        <Button label="Skip" variant="secondary" loading={busy} onPress={() => void skip()} style={styles.back} />
      </Screen>
    );
  }

  return (
    <Screen
      footer={
        <View style={styles.actions}>
          <Button label="Yes, with a different email" onPress={() => setStep('form')} />
          <Button label="Skip" variant="secondary" loading={busy} onPress={() => void skip()} />
          <Button label="No, I am new to ALLI" variant="ghost" loading={busy} onPress={() => void skip()} />
        </View>
      }
    >
      <Hero icon="question" title="Were you an AURA RUN member?" text="Bring your team and your shoe over to ALLI APP. It does not matter if the email you used there was made up or no longer works." />
      <WhatMoves />
      <Text variant="caption" color={colors.textFaint} center style={styles.skipNote}>
        New here? Tap Skip and go straight to your account. You can still bring an old account over later, from
        Account › Old AURA RUN account.
      </Text>
    </Screen>
  );
}

function Hero({ icon, title, text }: { icon: 'question' | 'refresh' | 'search' | 'time' | 'checkCircle' | 'warning'; title: string; text: string }) {
  return (
    <View style={styles.hero}>
      <Burst icon={icon} size={88} />
      <Text variant="titleLarge" center>
        {title}
      </Text>
      <Text variant="subtitle" color={colors.textDim} center>
        {text}
      </Text>
    </View>
  );
}

const styles = themed(() => ({
  hero: { alignItems: 'center', gap: spacing.sm, marginTop: spacing.lg, marginBottom: spacing.xl },
  actions: { gap: spacing.sm },
  error: { marginTop: spacing.md },
  back: { marginTop: spacing.md },
  skipNote: { marginTop: spacing.lg },
}));
