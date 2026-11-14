import { env, isAllirun } from '@/config/env';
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

const cookieSession = isAllirun;

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Sent as Idempotency-Key: a retried purchase or withdrawal happens once. */
  idempotencyKey?: string;
  /** Skip the Authorization header (sign-in, public catalogue). */
  anonymous?: boolean;
  signal?: AbortSignal;
};

/**
 * Thin typed fetch wrapper. Every call goes through here so auth, error shape
 * and the base URL are defined once.
 */
export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, anonymous, signal, idempotencyKey } = options;

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;

  // The live ALLI Run site signs in with an httpOnly cookie on the same origin: no bearer token.
  if (!anonymous && !cookieSession) {
    const token = await secure.get(SECURE_KEYS.session);
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${env.apiUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
    ...(cookieSession ? { credentials: 'same-origin' as const } : {}),
  });

  if (!response.ok) {
    const detail = await response.json().catch(() => null);
    // This app's own server answers { message }; the live ALLI Run back end answers { error }.
    const shaped = detail as { message?: string; error?: string } | null;
    const message = shaped?.message ?? shaped?.error ?? `Request failed (${response.status})`;
    throw new ApiError(message, response.status, (detail as { code?: string } | null)?.code);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/** Simulated network latency so mock mode exercises real loading states. */
export function delay<T>(value: T, ms = 400): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}
