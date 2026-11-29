import { Redirect } from 'expo-router';

import { nextOnboardingRoute } from '@/features/auth/onboardingStep';
import { useAuthStore } from '@/features/auth/store';
import { useTheme } from '@/theme';

/**
 * `/` — the address people type and the link they share.
 *
 * Two reasons this file exists rather than letting the router pick:
 *
 * - A signed-out visitor gets the front page (`/welcome`): the landing with "Sign up" and "Log in". Without this,
 *   `/` matched the tab group's own index (Today), which is behind the signed-in guard, and the router fell back
 *   to whichever screen it could reach: the AURA RUN question, which looks like being asked to sign up twice.
 * - Declaring `index` first in the root layout also fixes it as the stack's first screen, so a member who opens
 *   the site signed in starts on Today instead of on `/welcome` and being pushed across in front of them.
 *
 * `unknown` is the session check still running: the root layout draws nothing until it answers, and a redirect
 * at that moment would go to the front page and flash it at a signed-in member.
 */
export default function RootIndex() {
  useTheme();
  const state = useAuthStore();
  if (state.status === 'unknown') return null;
  // Signed in: the next onboarding step if one is pending (a new member, straight after the emailed code), else Today.
  const step = nextOnboardingRoute({ ...state, signedIn: state.status === 'signedIn' });
  return <Redirect href={state.status === 'signedIn' ? step ?? '/(tabs)' : '/welcome'} />;
}
