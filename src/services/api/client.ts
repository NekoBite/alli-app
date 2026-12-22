import { env, isAllirun, isAllirunApp } from '@/config/env';
import { noteError } from '@/services/recentErrors';
import { secure, SECURE_KEYS } from '@/services/storage/secure';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * The live site's web build: the session is the server's httpOnly cookie on the same origin, which
 * this code never sees. Everywhere else (the phone app on the live site, and the /v1 back end) the
 * session is a bearer token kept in the keychain.
 */
export const cookieSession = isAllirun && !isAllirunApp;

/**
 * The token, kept in memory once read. iOS keychain items here are readable only while the phone is
 * unlocked, and a run saves its steps with the screen locked, so the request must not depend on a
 * keychain read at that moment.
 */
let tokenCache: string | null | undefined;

async function sessionToken(): Promise<string | null> {
  if (tokenCache === undefined) tokenCache = await secure.get(SECURE_KEYS.session).catch(() => null);
  return tokenCache ?? null;
}

/** Stores the session token after sign-in (keychain, and memory for the locked-screen case). */
export async function rememberSession(token: string): Promise<void> {
  tokenCache = token;
  await secure.set(SECURE_KEYS.session, token);
}

/** Forgets the session token: sign-out, or the server said it is no longer valid. */
export async function forgetSession(): Promise<void> {
  tokenCache = null;
  await secure.remove(SECURE_KEYS.session).catch(() => undefined);
}

/** Whether a session token is stored (the phone app's quick "signed out" check at launch). */
export async function hasSession(): Promise<boolean> {
  return !!(await sessionToken());
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Sent as Idempotency-Key: a retried purchase or withdrawal happens once. */
  idempotencyKey?: string;
  /** Skip the Authorization header (sign-in, public catalogue). */
  anonymous?: boolean;
  /** Use this session token instead of the stored one (the first call right after sign-in). */
  token?: string;
  signal?: AbortSignal;
};

/**
 * Thin typed fetch wrapper. Every call goes through here so auth, error shape
 * and the base URL are defined once.
 */
export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, anonymous, signal, idempotencyKey, token: given } = options;

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;

  // The phone app on the live site asks for its session token in sign-in answers (the web build
  // never gets one: it has the httpOnly cookie).
  if (isAllirunApp) headers['X-Alli-Client'] = 'app';

  // The live ALLI APP site's web build signs in with an httpOnly cookie on the same origin: no bearer token.
  if (!anonymous && !cookieSession) {
    const token = given ?? (await sessionToken());
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  // Which call failed, without ids or the query string.
  const call = `${method} ${path.split('?')[0]!.replace(/\/\d+/g, '/#')}`;
  const response = await fetch(`${env.apiUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
    // The phone app's session is the bearer token alone: no cookie jar to go stale or disagree with it.
    ...(cookieSession ? { credentials: 'same-origin' as const } : isAllirunApp ? { credentials: 'omit' as const } : {}),
  }).catch((error: unknown) => {
    noteError(`${call}: ${error instanceof Error ? error.message : 'no answer'}`);
    throw error;
  });

  if (!response.ok) {
    const detail = await response.json().catch(() => null);
    // This app's own server answers { message }; the live ALLI APP back end answers { error }.
    const shaped = detail as { message?: string; error?: string } | null;
    const message = shaped?.message ?? shaped?.error ?? `Request failed (${response.status})`;
    // Kept for a problem report. A 401 is just a signed-out visitor.
    if (response.status !== 401) noteError(`${call} ${response.status}: ${message}`);
    throw new ApiError(message, response.status, (detail as { code?: string } | null)?.code);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/** Simulated network latency so mock mode exercises real loading states. */
export function delay<T>(value: T, ms = 400): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}
