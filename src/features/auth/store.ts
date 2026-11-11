import { create } from 'zustand';

import { isMock } from '@/config/env';
import { ApiError, authApi, referralApi, type AuthSession, type AuthUser, type OAuthCode } from '@/services/api';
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

  async restore() {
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

/** Stores the session and enters the signed-in state. */
async function signedIn(session: AuthSession, set: (partial: Partial<AuthState>) => void): Promise<void> {
  await secure.set(SECURE_KEYS.session, session.token);
  set({
    busy: false,
    status: 'signedIn',
    user: session.user,
    pendingEmail: undefined,
    isNewAccount: session.isNew === true,
    needsPassword: session.needsPassword === true,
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
