/**
 * Which onboarding screen a signed-in member must see next, or null for Today.
 *
 * The order is fixed: wallet-ready (not on the live site), choose a password, choose a username, the old-account
 * question. `Stack.Protected` in `app/_layout.tsx` only decides which screens may be opened; it never moves the
 * member, so the root layout and `app/index.tsx` send them here. Without that, a new member went from the emailed
 * code straight to Today and never saw the password, username or old-account steps.
 */
export type OnboardingFlags = {
  signedIn: boolean;
  isNewAccount: boolean;
  needsPassword: boolean;
  needsUsername: boolean;
  needsLegacy: boolean;
  /** Set only by a sign-in that just happened, so reopening the site never pulls a member out of Today for it. */
  legacyPrompted: boolean;
};

export type OnboardingRoute =
  | '/onboarding/wallet'
  | '/account/set-password'
  | '/onboarding/username'
  | '/onboarding/legacy';

export function nextOnboardingRoute(f: OnboardingFlags): OnboardingRoute | null {
  if (!f.signedIn) return null;
  if (f.isNewAccount) return '/onboarding/wallet';
  if (f.needsPassword) return '/account/set-password';
  if (f.needsUsername) return '/onboarding/username';
  if (f.needsLegacy && f.legacyPrompted) return '/onboarding/legacy';
  return null;
}

/**
 * Where a notice's link really goes. The notice that leads to the old-account step opens the step itself while the
 * member has not answered it; once they have (the step is closed), the same notice opens Account › Old AURA RUN account.
 */
export function noticeRoute(link: string, needsLegacy: boolean): string {
  if (link === '/onboarding/legacy' && !needsLegacy) return '/account/legacy';
  return link;
}
