// Must come first: ethers needs crypto.getRandomValues, which Hermes lacks.
import '@/polyfills';
// Registers the background location task. The OS can wake it into a process
// that has no React tree, so it has to be defined at import time, here.
import '@/features/run/background';

import { JetBrainsMono_400Regular } from '@expo-google-fonts/jetbrains-mono';
import {
  Urbanist_400Regular,
  Urbanist_500Medium,
  Urbanist_600SemiBold,
  Urbanist_700Bold,
} from '@expo-google-fonts/urbanist';
import { useFonts } from 'expo-font';
import {
  ErrorBoundary as RouterErrorBoundary,
  type ErrorBoundaryProps,
  Stack,
  useRouter,
  useSegments,
} from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useLayoutEffect } from 'react';
import { useColorScheme, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DemoRibbon, ToastHost } from '@/components';
import { isAllirun } from '@/config/env';
import { leaveLine } from '@/features/auth/inAppBrowser';
import { nextOnboardingRoute } from '@/features/auth/onboardingStep';
import { useAuthStore } from '@/features/auth/store';
import { PullToRefresh } from '@/features/refresh/PullToRefresh';
import { resolveScheme, useSettingsStore } from '@/features/settings/store';
import { ReportProblem } from '@/features/support/ReportProblem';
import { installErrorReporting, reportError, setErrorScreen } from '@/services/errorReport';
import { colors, setScheme, useTheme } from '@/theme';

/** Keyed by the family names in `src/theme/typography.ts`. */
const FONT_ASSETS = {
  Urbanist_400Regular,
  Urbanist_500Medium,
  Urbanist_600SemiBold,
  Urbanist_700Bold,
  JetBrainsMono_400Regular,
};

installErrorReporting();

/** A screen that fails to draw shows the router's error screen, as before, and is reported. */
export function ErrorBoundary(props: ErrorBoundaryProps) {
  useEffect(() => {
    void reportError(props.error, 'render');
  }, [props.error]);
  return <RouterErrorBoundary {...props} />;
}

export default function RootLayout() {
  const status = useAuthStore((state) => state.status);
  const isNewAccount = useAuthStore((state) => state.isNewAccount);
  const needsPassword = useAuthStore((state) => state.needsPassword);
  const needsUsername = useAuthStore((state) => state.needsUsername);
  const needsLegacy = useAuthStore((state) => state.needsLegacy);
  const legacyPrompted = useAuthStore((state) => state.legacyPrompted);
  const restore = useAuthStore((state) => state.restore);
  const settingsReady = useSettingsStore((state) => state.ready);
  const themePreference = useSettingsStore((state) => state.themePreference);
  const loadSettings = useSettingsStore((state) => state.load);
  const systemScheme = useColorScheme();
  const { scheme } = useTheme();
  // A font that fails to load falls back to the platform face; that is not worth a blank screen.
  const [fontsLoaded, fontError] = useFonts(FONT_ASSETS);

  useEffect(() => {
    void restore();
    void loadSettings();
  }, [restore, loadSettings]);

  // Before paint, so a change of preference (or the phone going dark at dusk) never shows a frame
  // in the old theme.
  useLayoutEffect(() => {
    setScheme(resolveScheme(themePreference, systemScheme));
  }, [themePreference, systemScheme]);

  // Until the stored session has been read, nothing is reachable, so the
  // signed-in routes do not flash before a redirect to sign-in.
  const signedIn = status === 'signedIn';
  const signedOut = status === 'signedOut';

  // Inside LINE, someone who still has to sign in is moved to the phone's browser, where Google works. A member already
  // signed in there stays: the other browser would not know them.
  useEffect(() => {
    if (isAllirun && signedOut) leaveLine();
  }, [signedOut]);

  // The onboarding steps (password, username, old-account question) are shown right after the sign-in that needs
  // them. `Stack.Protected` below only says which screens may be opened; it never moves anyone, and `/` sends a
  // signed-in member to Today, so the next step is chosen here. `legacyPrompted` is set only by a sign-in that
  // just happened, so a member who opens the site signed in is not thrown out of Today by the old-account
  // question (it stays reachable from Account › Old AURA RUN account). A member with no username is held on the
  // username step, because the username is their invite link.
  const router = useRouter();
  const segments = useSegments();
  const nextStep = nextOnboardingRoute({ signedIn, isNewAccount, needsPassword, needsUsername, needsLegacy, legacyPrompted });
  const here = `/${segments.join('/')}`;
  const onInvite = segments[0] === 'r';
  useEffect(() => {
    setErrorScreen(here);
  }, [here]);
  useEffect(() => {
    if (nextStep && here !== nextStep && !onInvite) router.replace(nextStep);
  }, [nextStep, here, onInvite, router]);

  // Also wait for the session check: until it answers no route is reachable, and the router would
  // send the address someone opened (a /wallet bookmark, a reload on /run) to the first screen.
  if ((!fontsLoaded && !fontError) || !settingsReady || status === 'unknown') {
    return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  }

  return (
    <SafeAreaProvider>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          // Every screen draws its own header (ScreenHeader), as the kit does.
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
          animation: 'slide_from_right',
        }}
      >
        {/* First, so it is the stack's first screen: `/` is Today for a member and the front page for everyone
            else (app/index.tsx decides), whichever way they arrived. No guard: the index has to exist while the
            session check runs. */}
        <Stack.Screen name="index" options={{ animation: 'none' }} />
        <Stack.Protected guard={signedOut}>
          {/* The front page: every signed-out visitor starts here, then Sign up → Create an account or Log in. */}
          <Stack.Screen name="welcome" options={{ animation: 'fade' }} />
        </Stack.Protected>
        <Stack.Protected guard={signedOut}>
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && isNewAccount}>
          {/* 1.3 — shown once, straight after the sign-in that created the account. */}
          <Stack.Screen name="onboarding/wallet" options={{ gestureEnabled: false }} />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && !isNewAccount && needsPassword}>
          {/* After a code sign-in for an account with no password: choose one (or "Later"). */}
          <Stack.Screen name="account/set-password" options={{ gestureEnabled: false }} />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && !isNewAccount && !needsPassword && needsUsername}>
          {/* Then the username: it is the member's invite link and QR code. */}
          <Stack.Screen name="onboarding/username" options={{ gestureEnabled: false }} />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && !isNewAccount && !needsPassword && !needsUsername && needsLegacy}>
          {/* Last: "Were you an AURA RUN member?" Their old account comes over, or staff are asked to find it. */}
          <Stack.Screen name="onboarding/legacy" options={{ gestureEnabled: false }} />
        </Stack.Protected>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="run/active" options={{ gestureEnabled: false }} />
          <Stack.Screen name="run/summary" options={{ gestureEnabled: false }} />
          <Stack.Screen name="run/credits" />
          <Stack.Screen name="run/stars" />
          <Stack.Screen name="run/report" />
          <Stack.Screen name="run/history" />
          <Stack.Screen name="run/cycles" />
          <Stack.Screen name="garden/shop" />
          <Stack.Screen name="garden/plot/[id]" />
          <Stack.Screen name="garden/minigame/[game]" options={{ presentation: 'fullScreenModal' }} />
          <Stack.Screen name="quests/weekly" />
          <Stack.Screen name="market/product/[id]" />
          <Stack.Screen name="market/cart" />
          <Stack.Screen name="market/checkout" />
          <Stack.Screen name="market/order/[id]" options={{ gestureEnabled: false }} />
          <Stack.Screen name="wallet/send" />
          <Stack.Screen name="wallet/receive" />
          <Stack.Screen name="wallet/alli" />
          <Stack.Screen name="wallet/transfer" />
          <Stack.Screen name="wallet/card" />
          <Stack.Screen name="referrals/index" />
          <Stack.Screen name="notifications" />
          <Stack.Screen name="account/notifications" />
          <Stack.Screen name="referrals/[program]/index" />
          <Stack.Screen name="referrals/[program]/tree" />
          <Stack.Screen name="referrals/share" />
          <Stack.Screen name="account/index" />
          <Stack.Screen name="account/appearance" />
          <Stack.Screen name="account/balance" />
          <Stack.Screen name="account/username" />
          <Stack.Screen name="account/password" />
          <Stack.Screen name="account/legacy" />
          <Stack.Screen name="achievements" />
        </Stack.Protected>
        {/* Invite links work signed in or out; the screen redirects either way. Declared last so
            it is never the stack's first (default) route. */}
        <Stack.Screen name="r/[code]" />
      </Stack>
      {signedIn ? <ReportProblem /> : null}
      <PullToRefresh />
      <ToastHost />
      <DemoRibbon />
    </SafeAreaProvider>
  );
}
