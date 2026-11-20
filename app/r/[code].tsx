import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';

import { useAuthStore } from '@/features/auth/store';
import { useTheme } from '@/theme';

/**
 * alli.app/r/<code> — an invite link (6.7). It opens Create an account; the code is held through sign-up (1.1 shows it) and
 * attributed to its own program once the friend is signed in. Signed-in members land on Today.
 */
export default function InviteLink() {
  useTheme();
  const { code } = useLocalSearchParams<{ code: string }>();
  const setReferralCode = useAuthStore((s) => s.setReferralCode);
  const status = useAuthStore((s) => s.status);

  useEffect(() => {
    if (code) setReferralCode(code);
  }, [code, setReferralCode]);

  if (status === 'unknown') return null;
  return <Redirect href={status === 'signedIn' ? '/(tabs)' : { pathname: '/sign-in', params: { mode: 'signup' } }} />;
}
