/**
 * Web has no keychain. The session lives in sessionStorage: gone when the tab closes, never shared
 * with another tab. The live ALLI Run site does not use it at all (its session is an httpOnly cookie
 * the page cannot read); mock mode and the demo do. Do not hold a wallet key here:
 * `SECURE_KEYS.wallet` must stay native-only.
 */
import { env } from '@/config/env';

/** The demo shares the real site's origin; its keys are kept apart. */
const ns = (key: string) => (env.demo ? `demo:${key}` : key);
const store = (): Storage | null => {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
};

export const secure = {
  async get(key: string): Promise<string | null> {
    return store()?.getItem(ns(key)) ?? null;
  },

  async set(key: string, value: string): Promise<void> {
    if (key === SECURE_KEYS.wallet) throw new Error('The web preview does not hold wallet keys.');
    store()?.setItem(ns(key), value);
  },

  async remove(key: string): Promise<void> {
    store()?.removeItem(ns(key));
  },
};

export const SECURE_KEYS = {
  session: 'alli.session',
  wallet: 'alli.wallet.v1',
} as const;
