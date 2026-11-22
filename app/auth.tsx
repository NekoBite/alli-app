import { Redirect } from 'expo-router';

import { useAuthStore } from '@/features/auth/store';
import { useTheme } from '@/theme';

/**
 * alli://auth — where Google sign-in sends the phone app back (`features/auth/liveGoogle.ts`).
 * expo-web-browser reads the code from the URL; on Android the same URL also opens this route, so it
 * only has to step aside: signed-in members go to Today, everyone else back to sign-in, where the
 * Google button is still busy finishing (or shows why it did not).
 */
export default function AuthReturn() {
  useTheme();
  const status = useAuthStore((s) => s.status);
  if (status === 'unknown') return null;
  return <Redirect href={status === 'signedIn' ? '/(tabs)' : '/sign-in'} />;
}
