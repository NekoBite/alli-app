// Registers the location task. The OS can wake it into a process with no React tree, so it is defined at import time.
import { stopBackgroundLocation } from '@/features/run/background';

import { JetBrainsMono_400Regular } from '@expo-google-fonts/jetbrains-mono';
import { Urbanist_400Regular, Urbanist_500Medium, Urbanist_600SemiBold, Urbanist_700Bold } from '@expo-google-fonts/urbanist';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useLayoutEffect } from 'react';
import { useColorScheme, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { resolveScheme, useSettingsStore } from '@/features/settings/store';
import { colors, setScheme, useTheme } from '@/theme';

import { loadDailySteps, useDailySteps, useStepCounting } from '../src/daily';
import { useWalkStore } from '../src/store';
import { TouchDiary } from '../src/TouchDiary';
import { ToastHost } from '../src/ui';

export { ErrorBoundary } from 'expo-router';

const FONT_ASSETS = { Urbanist_400Regular, Urbanist_500Medium, Urbanist_600SemiBold, Urbanist_700Bold, JetBrainsMono_400Regular };

export default function RootLayout() {
  const { ready, themePreference, walkthroughSeen, load } = useSettingsStore();
  const walksReady = useWalkStore((s) => s.ready);
  const loadWalks = useWalkStore((s) => s.load);
  const stepsReady = useDailySteps((s) => s.ready);
  const systemScheme = useColorScheme();
  const { scheme } = useTheme();
  const [fontsLoaded, fontError] = useFonts(FONT_ASSETS);

  useEffect(() => {
    void load();
    void loadWalks().then(() => loadDailySteps(useWalkStore.getState().walks));
    // Android brings the location task back with an app that was closed on a walk. That walk returns paused,
    // and nothing is recorded until Resume.
    void stopBackgroundLocation();
  }, [load, loadWalks]);
  // From the moment the first screen has said what is counted.
  useStepCounting(ready && walkthroughSeen && stepsReady);
  useLayoutEffect(() => {
    setScheme(resolveScheme(themePreference, systemScheme));
  }, [themePreference, systemScheme]);

  if ((!fontsLoaded && !fontError) || !ready || !walksReady || !stepsReady) {
    return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  }
  return (
    <SafeAreaProvider>
      <TouchDiary>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'slide_from_right' }}>
        <Stack.Protected guard={walkthroughSeen}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="record" options={{ gestureEnabled: false }} />
          <Stack.Screen name="walk/[id]" />
          <Stack.Screen name="report" />
          <Stack.Screen name="settings" />
          <Stack.Screen name="check" />
        </Stack.Protected>
        <Stack.Protected guard={!walkthroughSeen}>
          <Stack.Screen name="intro" options={{ animation: 'fade' }} />
        </Stack.Protected>
        <Stack.Screen name="privacy" />
      </Stack>
      <ToastHost />
      </TouchDiary>
    </SafeAreaProvider>
  );
}
