import { isAllirun, isMock } from '@/config/env';
import { allirunAuth } from './allirun';
import { delay, request } from './client';

export type OAuthProvider = 'google' | 'facebook' | 'x';

export type AuthUser = {
  id: string;
  /** Null for an account that only ever signed in with a provider that gives no email (X). */
  email: string | null;
  displayName: string | null;
  walletAddress: string | null;
  createdAt: string;
  /** Self-chosen, set once; it is also the member's invite link (alliapp.io/r/<username>). */
  username?: string | null;
  /** Members sign in with a password after their first emailed code. */
  hasPassword?: boolean;
  isStaff?: boolean;
};

export type AuthSession = {
  token: string;
  expiresAt: string;
  user: AuthUser;
  /** True when this sign-in created the account: the app shows the wallet-ready screen once. */
  isNew?: boolean;
  /** The member has not chosen a username yet. */
  needsUsername?: boolean;
  /** The member has no password yet: the app asks for one now. */
  needsPassword?: boolean;
  /** Ask once whether the member had an account on the old AURA RUN site, to bring it over. */
  needsLegacy?: boolean;
  /**
   * Whether that question is shown right after signing in. False when staff turned it off at sign-up: the member was
   * sent a notice that opens it instead. Absent (an older back end, the demo): shown, as before.
   */
  legacyAtSignup?: boolean;
};

/** Password sign-in either signs in, or (an account with no password yet) emails a code instead. */
export type PasswordLoginResult = AuthSession | { needsPassword: true };

/** What the phone hands the server after a provider's consent screen. */
export type OAuthCode = {
  provider: OAuthProvider;
  code: string;
  codeVerifier: string;
  redirectUri: string;
};

/**
 * Sign-in. Two roads to one session: a six-digit code by email, or a
 * provider's consent screen. In both cases the server is the only party that
 * mints a session, and for a provider it is the server, holding the client
 * secret, that exchanges the authorization code. No provider token ever
 * touches the phone.
 */
export interface AuthApi {
  requestCode(email: string): Promise<void>;
  /** `ref` is the invite (a code or a username) the account was opened through; used on sign-up only. */
  verifyCode(email: string, code: string, ref?: string): Promise<AuthSession>;
  signInWithProvider(input: OAuthCode, ref?: string): Promise<AuthSession>;
  loginWithPassword(email: string, password: string): Promise<PasswordLoginResult>;
  me(): Promise<AuthUser>;
  logout(): Promise<void>;
}

const live: AuthApi = {
  requestCode: (email) =>
    request('/v1/auth/request-code', { method: 'POST', body: { email }, anonymous: true }),
  verifyCode: (email, code, ref) =>
    request('/v1/auth/verify-code', { method: 'POST', body: { email, code, ref }, anonymous: true }),
  signInWithProvider: (input, ref) =>
    request('/v1/auth/oauth', { method: 'POST', body: { ...input, ref }, anonymous: true }),
  loginWithPassword: (email, password) =>
    request('/v1/auth/login', { method: 'POST', body: { email, password }, anonymous: true }),
  me: () => request('/v1/auth/me'),
  logout: () => request('/v1/auth/logout', { method: 'POST' }),
};

const HOUR = 3_600_000;

function mockSession(email: string | null, displayName: string | null): AuthSession {
  return {
    // Mock mode treats every sign-in as the first, so the onboarding screens can be reviewed.
    isNew: true,
    needsLegacy: true,
    token: `mock-session-${Date.now().toString(36)}`,
    expiresAt: new Date(Date.now() + 30 * 24 * HOUR).toISOString(),
    user: {
      id: 'user-mock',
      email,
      displayName,
      walletAddress: null,
      createdAt: new Date(Date.now() - 40 * 24 * HOUR).toISOString(),
      username: null,
      hasPassword: false,
    },
    needsUsername: true,
    needsPassword: email !== null,
  };
}

let mockUser: AuthUser = mockSession('demo@alli.app', 'Demo runner').user;

const mock: AuthApi = {
  requestCode: () => delay(undefined, 500),

  async verifyCode(email, code) {
    if (!/^\d{6}$/.test(code)) throw new Error('That code is not valid or has expired.');
    const session = mockSession(email.trim().toLowerCase(), null);
    mockUser = session.user;
    return delay(session, 600);
  },

  async signInWithProvider({ provider }) {
    const names = { google: 'Google', facebook: 'Facebook', x: 'X' } as const;
    const session = mockSession(
      provider === 'x' ? null : `${provider}-demo@alli.app`,
      `${names[provider]} demo`,
    );
    mockUser = session.user;
    return delay(session, 600);
  },

  async loginWithPassword(email, password) {
    if (password.length < 8) throw new Error('Incorrect email or password');
    const session = mockSession(email.trim().toLowerCase(), null);
    mockUser = { ...session.user, hasPassword: true };
    return delay({ ...session, isNew: false, user: mockUser, needsPassword: false }, 600);
  },

  me: () => delay({ ...mockUser }),
  logout: () => delay(undefined, 200),
};

export const authApi: AuthApi = isMock ? mock : isAllirun ? allirunAuth : live;
