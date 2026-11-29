import { nextOnboardingRoute, type OnboardingFlags } from './onboardingStep';

const base: OnboardingFlags = {
  signedIn: true,
  isNewAccount: false,
  needsPassword: false,
  needsUsername: false,
  needsLegacy: false,
  legacyPrompted: false,
};
const next = (f: Partial<OnboardingFlags>) => nextOnboardingRoute({ ...base, ...f });

describe('nextOnboardingRoute', () => {
  it('sends a brand-new member through password, username and the old-account question, in that order', () => {
    const flags = { needsPassword: true, needsUsername: true, needsLegacy: true, legacyPrompted: true };
    expect(next(flags)).toBe('/account/set-password');
    expect(next({ ...flags, needsPassword: false })).toBe('/onboarding/username');
    expect(next({ ...flags, needsPassword: false, needsUsername: false })).toBe('/onboarding/legacy');
    expect(next({ ...flags, needsPassword: false, needsUsername: false, needsLegacy: false })).toBeNull();
  });

  it('shows the wallet-ready screen first where one exists', () => {
    expect(next({ isNewAccount: true, needsPassword: true })).toBe('/onboarding/wallet');
  });

  it('does nothing for a signed-out visitor', () => {
    expect(next({ signedIn: false, needsPassword: true, needsUsername: true })).toBeNull();
  });

  it('does not pull a member who reopened the site out of Today for the old-account question', () => {
    expect(next({ needsLegacy: true, legacyPrompted: false })).toBeNull();
  });

  it('still holds a member with no username on the username step', () => {
    expect(next({ needsUsername: true })).toBe('/onboarding/username');
  });

  it('goes to Today for a member with nothing pending', () => {
    expect(next({})).toBeNull();
  });
});
