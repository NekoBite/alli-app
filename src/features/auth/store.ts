import { create } from 'zustand';

import { isAllirun, isMock } from '@/config/env';
import { ApiError, authApi, referralApi, type AuthSession, type AuthUser, type OAuthCode } from '@/services/api';
import { allirunAuth, GOOGLE_ERRORS } from '@/services/api/allirun';
import { secure, SECURE_KEYS } from '@/services/storage/secure';

/**
 * `unknown` until the stored session has been looked at, so the router does
 * not bounce a signed-in user through the sign-in screen on every launch.
 */
export type AuthStatus = 'unknown' | 'signedOut' | 'signedIn';

type AuthState = {
  status: AuthStatus;
  user?: AuthUser;
  /** The address a code was sent to, while the code screen is up. */
  pendingEmail?: string;
  /**
   * True straight after the sign-in that created the account, until the wallet-ready screen
   * (1.3) is dismissed. Never restored from storage: a relaunch goes to Today.
   */
  isNewAccount: boolean;
  /**
   * An invite code from an `alli.app/r/<code>` link, held until the member is signed in and then
   * sent to the server once, which binds them to that sponsor in that code's program only.
   */
  referralCode?: string;
  /**
   * The member has no password yet. Set by the code sign-in that says so; the root layout then shows
   * the choose-a-password screen until one is set (or the member skips it for now).
   */
  needsPassword: boolean;
  /**
   * The member has no username, so no invite link. The root layout shows the choose-a-username
   * screen after the wallet and password steps until one is set.
   */
  needsUsername: boolean;
  /**
   * Ask once, after the other onboarding steps, whether the member had an account on the old AURA RUN site
   * (the old account with their email, or a request for staff to find one).
   */
  needsLegacy: boolean;
  busy: boolean;
  error?: string;

  /** Reads the stored session. Called once at launch. */
  restore: () => Promise<void>;
  requestCode: (email: string) => Promise<void>;
  verifyCode: (code: string) => Promise<void>;
  signInWithProvider: (input: OAuthCode) => Promise<void>;
  /**
   * Email and password. An account with no password yet is emailed a code instead: the code screen
   * opens, and after it the member chooses a password.
   */
  loginWithPassword: (email: string, password: string) => Promise<void>;
  /** The password is set, or the member chose "later". */
  passwordDone: () => void;
  /** The username is set: it is now the member's invite link. */
  usernameDone: (username: string) => void;
  /** The old-account question is answered (moved, asked staff, or "I'm new"). */
  legacyDone: () => void;
  /** Refreshes the signed-in user (username, password state). */
  refreshUser: () => Promise<void>;
  signOut: () => Promise<void>;
  /** Back from the code screen to the email screen. */
  cancelCode: () => void;
  /** Leaves the wallet-ready screen for Today. */
  finishOnboarding: () => void;
  /** Remembers an invite code; attributed straight away if already signed in. */
  setReferralCode: (code: string) => void;
};

export const useAuthStore = create<AuthState>((set, get) => ({
  status: 'unknown',
  busy: false,
  isNewAccount: false,
  needsPassword: false,
  needsUsername: false,
  needsLegacy: false,

  async restore() {
    if (isAllirun) {
      await restoreCookieSession(set);
      return;
    }
    let token: string | null = null;
    try {
      token = await secure.get(SECURE_KEYS.session);
    } catch {
      token = null;
    }
    if (!token) {
      set({ status: 'signedOut' });
      return;
    }
    // A token is enough to let the user in; the profile is refreshed on the
    // side. Only a definite rejection from the server signs them out — a
    // dead network on launch must not.
    set({ status: 'signedIn' });
    try {
      set({ user: await authApi.me() });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await secure.remove(SECURE_KEYS.session).catch(() => undefined);
        set({ status: 'signedOut', user: undefined });
      }
    }
  },

  async requestCode(email) {
    const address = email.trim().toLowerCase();
    set({ busy: true, error: undefined });
    try {
      await authApi.requestCode(address);
      set({ busy: false, pendingEmail: address });
    } catch (error) {
      set({ busy: false, error: (error as Error).message });
      throw error;
    }
  },

  async verifyCode(code) {
    const email = get().pendingEmail;
    if (!email) throw new Error('Enter your email first.');
    set({ busy: true, error: undefined });
    try {
      // The invite goes with the sign-in: a new account is placed under it there and then, which is
      // what an invite-only sign-up needs. An existing account's sponsor never moves.
      const session = await authApi.verifyCode(email, code.trim(), get().referralCode);
      await signedIn(session, set);
      void attributePending(get, set);
    } catch (error) {
      set({ busy: false, error: (error as Error).message });
      throw error;
    }
  },

  async signInWithProvider(input) {
    set({ busy: true, error: undefined });
    try {
      const session = await authApi.signInWithProvider(input, get().referralCode);
      await signedIn(session, set);
      void attributePending(get, set);
    } catch (error) {
      set({ busy: false, error: (error as Error).message });
      throw error;
    }
  },

  async loginWithPassword(email, password) {
    const address = email.trim().toLowerCase();
    set({ busy: true, error: undefined });
    try {
      const result = await authApi.loginWithPassword(address, password);
      if (!('token' in result)) {
        // No password yet: a code is on its way. The code screen opens; a password is chosen after.
        set({ busy: false, pendingEmail: address });
        return;
      }
      await signedIn(result, set);
    } catch (error) {
      set({ busy: false, error: (error as Error).message });
      throw error;
    }
  },

  passwordDone() {
    set({ needsPassword: false, user: get().user ? { ...get().user!, hasPassword: true } : undefined });
  },

  usernameDone(username) {
    const user = get().user;
    set({ needsUsername: false, user: user ? { ...user, username, displayName: user.displayName ?? username } : undefined });
  },

  legacyDone() {
    set({ needsLegacy: false });
  },

  async refreshUser() {
    try {
      set({ user: await authApi.me() });
    } catch {
      // Best effort; the screens that need it show their own errors.
    }
  },

  async signOut() {
    // Revoke server-side first, best effort: a token the server no longer
    // honours is the point, and a failed call must not keep the user in.
    if (!isMock) await authApi.logout().catch(() => undefined);
    else await authApi.logout();
    await secure.remove(SECURE_KEYS.session).catch(() => undefined);
    set({
      status: 'signedOut',
      user: undefined,
      pendingEmail: undefined,
      error: undefined,
      isNewAccount: false,
      needsPassword: false,
      needsUsername: false,
      needsLegacy: false,
    });
  },

  cancelCode() {
    set({ pendingEmail: undefined, error: undefined });
  },

  finishOnboarding() {
    set({ isNewAccount: false });
  },

  setReferralCode(code) {
    // Program codes are upper case (RUN-7KQ2XA); a username invite keeps its case for display.
    const trimmed = code.trim();
    set({ referralCode: /^[A-Za-z]{3}-[A-Za-z0-9]{6}$/.test(trimmed) ? trimmed.toUpperCase() : trimmed });
    if (get().status === 'signedIn') void attributePending(get, set);
  },
}));

/**
 * The live ALLI Run site: the session is that server's httpOnly cookie, which this code cannot see,
 * so the only way to know is to ask. A Google sign-in that did not complete comes back as ?e=<key>.
 */
async function restoreCookieSession(set: (partial: Partial<AuthState>) => void): Promise<void> {
  const loc = (globalThis as unknown as { location?: { search: string; pathname: string; hash: string } }).location;
  const failed = loc ? new URLSearchParams(loc.search).get('e') : null;
  if (failed && loc) {
    const h = (globalThis as unknown as { history?: { replaceState: (a: unknown, b: string, c: string) => void } }).history;
    h?.replaceState(null, '', loc.pathname);
  }
  try {
    const me = await allirunAuth.loadMe();
    set({
      status: 'signedIn',
      user: await authApi.me(),
      isNewAccount: !me.onboarded,
      needsPassword: false,
      needsUsername: !me.username,
      needsLegacy: me.legacyPrompt === true,
      error: undefined,
    });
  } catch (error) {
    set({
      status: 'signedOut',
      user: undefined,
      error: failed ? GOOGLE_ERRORS[failed] ?? GOOGLE_ERRORS.google_failed : error instanceof ApiError && error.status !== 401 ? (error as Error).message : undefined,
    });
  }
}

/** Stores the session and enters the signed-in state. */
async function signedIn(session: AuthSession, set: (partial: Partial<AuthState>) => void): Promise<void> {
  // On the live site the session is a cookie the server set; there is nothing for the app to store.
  if (!isAllirun) await secure.set(SECURE_KEYS.session, session.token);
  set({
    busy: false,
    status: 'signedIn',
    user: session.user,
    pendingEmail: undefined,
    isNewAccount: session.isNew === true,
    needsPassword: session.needsPassword === true,
    // Only the live ALLI Run site makes the username the invite link today; elsewhere it stays optional.
    needsUsername: isAllirun && session.needsUsername === true,
    needsLegacy: session.needsLegacy === true,
  });
}

/**
 * Sends a held invite code, once. Best effort: attribution is a nice-to-have for the member and a
 * failure (bad code, already attributed in that program) must never block sign-in.
 */
async function attributePending(
  get: () => AuthState,
  set: (partial: Partial<AuthState>) => void,
): Promise<void> {
  const code = get().referralCode;
  if (!code) return;
  set({ referralCode: undefined });
  try {
    await referralApi.attribute(code);
  } catch {
    // Attribution happens at first join only; a later or invalid link does nothing.
  }
}
