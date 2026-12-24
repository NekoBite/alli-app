import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  View,
} from 'react-native';

import {
  BackButton,
  BrandMark,
  Button,
  Divider,
  Field,
  Icon,
  Pill,
  Screen,
  Text,
  toast,
} from '@/components';
import { isAllirun, isAllirunApp, isMock } from '@/config/env';
import { currentInAppBrowser } from '@/features/auth/inAppBrowser';
import { useOAuth } from '@/features/auth/oauth';
import { OpenInBrowser } from '@/features/auth/OpenInBrowser';
import { useAuthStore } from '@/features/auth/store';
import { SeasonLogo } from '@/features/landing/SeasonLogo';
import { authApi, type OAuthCode } from '@/services/api';
import { googleSignInUrl, publicInfo } from '@/services/api/allirun';
import { colors, fonts, radius, spacing, themed, useTheme } from '@/theme';

/** Seconds before "Resend" comes back. The server rate-limits too; this only keeps the UI honest. */
const RESEND_AFTER = 60;

export type AuthMode = 'signup' | 'signin';

/**
 * 1.1 Create an account / Log in → 1.2 Verify code. Reached from the front page's Sign up (`?mode=signup`) or
 * Log in (`?mode=signin`) or an invite link (sign-up). One route: the code step is the same screen with an email held.
 */
export default function SignInScreen() {
  useTheme();
  const pendingEmail = useAuthStore((s) => s.pendingEmail);
  const { mode: param } = useLocalSearchParams<{ mode?: string }>();
  const mode: AuthMode = param === 'signup' ? 'signup' : 'signin';
  return pendingEmail ? <VerifyCode email={pendingEmail} mode={mode} /> : <EnterEmail mode={mode} />;
}

/** Back to the front page, or wherever the visitor came from. */
function useLeave() {
  const router = useRouter();
  return () => {
    useAuthStore.setState({ error: undefined });
    if (router.canGoBack()) router.back();
    else router.replace('/welcome');
  };
}

function EnterEmail({ mode }: { mode: AuthMode }) {
  const { busy, error, requestCode, signInWithProvider, loginWithPassword, referralCode } = useAuthStore();
  const router = useRouter();
  const leave = useLeave();
  const [email, setEmail] = useState('');
  // Signing in is with a password (members choose one after their first code); creating an account, a forgotten
  // password, or an account with no password yet uses an emailed code.
  const withPassword = mode === 'signin';
  const [password, setPassword] = useState('');
  const switchTo = (next: AuthMode) => {
    useAuthStore.setState({ error: undefined });
    router.setParams({ mode: next });
  };

  const onProvider = async (input: OAuthCode) => {
    try {
      await signInWithProvider(input);
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };
  const google = useOAuth('google', onProvider);
  const facebook = useOAuth('facebook', onProvider);
  const x = useOAuth('x', onProvider);

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  const onSendCode = async () => {
    try {
      await requestCode(email);
    } catch {
      // The store holds the message; it renders under the field.
    }
  };

  const onPassword = async () => {
    try {
      await loginWithPassword(email, password);
      // An account with no password yet was emailed a code instead; the code screen is now up.
      if (useAuthStore.getState().pendingEmail) toast('This account has no password yet. We emailed you a code.');
    } catch {
      // The store holds the message; it renders under the field. A locked account says so in that message, and the
      // "Email me a code" button below is the way in: it is the same account, and the code is not behind the lock.
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
      <Screen plain>
        <View style={styles.back}>
          <BackButton onPress={leave} />
        </View>
        <View style={styles.top}>
          <SeasonLogo size={72} />
          <Text variant="titleLarge" center>
            {withPassword ? 'Welcome back' : 'Create your account'}
          </Text>
          <Text variant="subtitle" color={colors.textDim} center>
            {withPassword
              ? 'Log in with your email and password.'
              : 'Enter your email and we will send you a 6-digit code. Then set up your wallet, password and username.'}
          </Text>
          {withPassword ? null : (
            <Pill kind="status" color={colors.ok} label={isAllirun ? 'No wallet to install: your deposit address is made for you' : 'Free wallet + Leather NFT shoe on sign-up'} style={styles.centered} />
          )}
          {/* The inviter's name, set as large as the heading above and in the logo green: it is the reason the
              friend is here, and at label size it read as a footnote nobody noticed. */}
          {referralCode ? (
            <Text variant="titleLarge" center color={colors.accent}>
              {/^[A-Za-z]{3}-[A-Za-z0-9]{6}$/.test(referralCode) ? `Invited with ${referralCode}` : `Invited by @${referralCode}`}
            </Text>
          ) : null}
        </View>

        <View style={styles.form}>
          <Field
            label="Email"
            icon="message"
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            returnKeyType={withPassword ? 'next' : 'send'}
            onSubmitEditing={() => !withPassword && emailValid && void onSendCode()}
            accessibilityLabel="Email address"
            error={withPassword ? undefined : error}
          />
          {withPassword ? (
            <>
              <Field
                label="Password"
                icon="password"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="current-password"
                textContentType="password"
                returnKeyType="go"
                onSubmitEditing={() => emailValid && password && void onPassword()}
                accessibilityLabel="Password"
                error={error}
              />
              <Button label="Log in" loading={busy} disabled={!emailValid || !password} onPress={() => void onPassword()} />
              <Button
                label="Forgot or no password? Email me a code"
                variant="secondary"
                disabled={!emailValid || busy}
                onPress={() => void onSendCode()}
              />
            </>
          ) : (
            <Button label="Send me a code" loading={busy} disabled={!emailValid} onPress={() => void onSendCode()} />
          )}
          <Button
            label={withPassword ? 'New to ALLI? Create an account' : 'Already have an account? Log in'}
            variant="ghost"
            onPress={() => switchTo(withPassword ? 'signup' : 'signin')}
          />
        </View>

        {isAllirun ? (
          <LiveProviders busy={busy} referralCode={referralCode} />
        ) : (
        <View style={styles.providers}>
          <Divider label="or" />
          {([[google, 'google'], [facebook, 'facebook'], [x, 'x']] as const).map(([provider, brand]) => (
            <Button
              key={provider.label}
              label={`Continue with ${provider.label}`}
              variant="outline"
              disabled={busy || !provider.available}
              onPress={() => void provider.prompt()}
              icon={<BrandMark brand={brand} size={22} />}
            />
          ))}
          <Text variant="label" color={colors.textFaint} center>
            A provider is greyed out until its client ID is configured. Your session token lives in the
            device keychain.
          </Text>
        </View>
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}

/**
 * The live ALLI APP site: Google only, through that server, which holds the client secret. On the
 * web it is a full-page redirect and the session cookie is set on the way back; in the phone app it
 * opens the phone's browser and comes back to alli://auth (`features/auth/liveGoogle.ts`).
 */
function LiveProviders({ busy, referralCode }: { busy: boolean; referralCode?: string }) {
  const signInWithLiveGoogle = useAuthStore((s) => s.signInWithLiveGoogle);
  const [google, setGoogle] = useState<boolean | null>(null);
  useEffect(() => {
    publicInfo()
      .then((info) => setGoogle(info.googleEnabled))
      .catch(() => setGoogle(false));
  }, []);
  if (google === false) return null;
  const browser = currentInAppBrowser();
  if (browser) {
    return (
      <View style={styles.providers}>
        <Divider label="or" />
        <OpenInBrowser browser={browser} referralCode={referralCode} />
      </View>
    );
  }
  return (
    <View style={styles.providers}>
      <Divider label="or" />
      <Button
        label="Continue with Google"
        variant="outline"
        disabled={busy || google === null}
        onPress={() => {
          // The phone app: the phone's browser, then back to alli://auth with a one-time code.
          if (isAllirunApp) {
            void signInWithLiveGoogle();
            return;
          }
          const w = globalThis as unknown as { location?: { assign: (url: string) => void } };
          w.location?.assign(googleSignInUrl(referralCode));
        }}
        icon={<BrandMark brand="google" size={22} />}
      />
    </View>
  );
}

function VerifyCode({ email, mode }: { email: string; mode: AuthMode }) {
  const { busy, error, verifyCode, cancelCode } = useAuthStore();
  const [code, setCode] = useState('');
  const [wait, setWait] = useState(RESEND_AFTER);
  const [shake] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const doShake = () => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
    Animated.sequence(
      [10, -10, 7, -7, 0].map((toValue) =>
        Animated.timing(shake, { toValue, duration: 55, useNativeDriver: true }),
      ),
    ).start();
  };

  const submit = async (value: string) => {
    try {
      await verifyCode(value);
    } catch {
      setCode('');
      doShake();
    }
  };

  const press = (key: string) => {
    if (key === '⌫') return setCode((c) => c.slice(0, -1));
    setCode((c) => (c.length < 6 ? c + key : c));
  };

  const paste = async () => {
    const text = (await Clipboard.getStringAsync().catch(() => '')).replace(/\D/g, '');
    if (text.length === 6) setCode(text);
    else toast('No six-digit code on the clipboard');
  };

  const resend = async () => {
    try {
      await authApi.requestCode(email);
      setWait(RESEND_AFTER);
      toast('A new code is on its way');
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  const mm = Math.floor(wait / 60);
  const ss = String(wait % 60).padStart(2, '0');

  return (
    <Screen
      plain
      footer={
        <View style={styles.keypad}>
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((key, i) =>
            key ? (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityLabel={key === '⌫' ? 'Delete' : key}
                onPress={() => press(key)}
                style={({ pressed }) => [styles.key, pressed && styles.keyPressed]}
              >
                {key === '⌫' ? <Icon name="back" size={24} /> : <Text style={styles.keyText}>{key}</Text>}
              </Pressable>
            ) : (
              <View key={`gap-${i}`} style={[styles.key, styles.keyGap]} />
            ),
          )}
        </View>
      }
    >
      <View style={styles.back}>
        <BackButton onPress={cancelCode} />
      </View>
      <View style={styles.intro}>
        <Text variant="titleLarge">Enter the code</Text>
        <Text variant="subtitle" color={colors.textDim}>
          We sent a 6-digit code to {email}. It expires in 10 minutes.
          {isMock ? ' Mock mode: any six digits will do.' : ''}
        </Text>
      </View>

      <Pressable
        onLongPress={() => void paste()}
        accessibilityLabel={`Code, ${code.length} of 6 digits entered. Long-press to paste.`}
      >
        <Animated.View style={[styles.boxes, { transform: [{ translateX: shake }] }]}>
          {Array.from({ length: 6 }, (_, i) => {
            const active = i === code.length;
            return (
              <View key={i} style={[styles.box, active && styles.boxActive, !!error && styles.boxError]}>
                <Text style={styles.digit}>{code[i] ?? ''}</Text>
              </View>
            );
          })}
        </Animated.View>
      </Pressable>
      {error ? (
        <Text variant="caption" color={colors.danger} center style={styles.error}>
          {error}
        </Text>
      ) : null}

      <View style={styles.resend}>
        {wait > 0 ? (
          <Text variant="body" color={colors.textDim} center>
            You can resend the code in {mm}:{ss}
          </Text>
        ) : (
          <Text variant="body" color={colors.textDim} center>
            Didn’t get it?
          </Text>
        )}
        <Pressable accessibilityRole="button" disabled={wait > 0} onPress={() => void resend()} hitSlop={8}>
          <Text variant="bodyStrong" color={wait > 0 ? colors.placeholder : colors.accent} center>
            Resend code
          </Text>
        </Pressable>
      </View>

      <View style={styles.form}>
        <Button label={mode === 'signup' ? 'Create account' : 'Log in'} loading={busy} disabled={code.length !== 6} onPress={() => void submit(code)} />
        <Button label="Use a different email" variant="ghost" onPress={cancelCode} />
      </View>
    </Screen>
  );
}

const styles = themed(() => ({
  flex: { flex: 1 },
  top: { alignItems: 'center', gap: spacing.md, marginBottom: spacing.xxl },
  centered: { alignSelf: 'center' },
  form: { gap: spacing.lg },
  providers: { gap: spacing.lg, marginTop: spacing.xl },
  back: { minHeight: 72, justifyContent: 'center' },
  intro: { gap: spacing.sm, marginBottom: spacing.xxl },
  boxes: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  // The kit's PIN box: 12 pt corners, and a green outline on a soft green fill for the one in focus.
  box: {
    flex: 1,
    height: 64,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxActive: { borderWidth: 2, borderColor: colors.primary, backgroundColor: colors.primarySoft },
  boxError: { borderColor: colors.danger },
  digit: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 32, color: colors.text },
  error: { marginBottom: spacing.sm },
  resend: { gap: spacing.sm, marginVertical: spacing.lg },
  keypad: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.sm, justifyContent: 'space-between' },
  key: {
    width: '31.5%',
    height: 56,
    borderRadius: radius.lg,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyPressed: { backgroundColor: colors.track },
  keyGap: { backgroundColor: 'transparent' },
  keyText: { fontFamily: fonts.medium, fontSize: 24, lineHeight: 32, color: colors.text },
}));
