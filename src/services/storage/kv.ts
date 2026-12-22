import AsyncStorage from '@react-native-async-storage/async-storage';

import { env } from '@/config/env';

/**
 * The demo is served from the same web address as the real app, so it shares the browser's storage.
 * Its keys get their own prefix: a demo run must never appear in a member's history, nor a half-done
 * demo run resume in the real app.
 */
const ns = (key: string) => (env.demo ? `demo:${key}` : key);

/**
 * Non-sensitive persistence: cached balances, draft runs, UI preferences.
 * Never put keys, seed phrases or session tokens here — use `secure.ts`.
 */
export const kv = {
  async get<T>(key: string): Promise<T | null> {
    const raw = await AsyncStorage.getItem(ns(key));
    if (raw === null) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  },

  async set<T>(key: string, value: T): Promise<void> {
    await AsyncStorage.setItem(ns(key), JSON.stringify(value));
  },

  async remove(key: string): Promise<void> {
    await AsyncStorage.removeItem(ns(key));
  },
};

export const KEYS = {
  runHistory: 'alli.run.history',
  /** The in-progress run, so closing the app mid-run does not lose it. */
  runDraft: 'alli.run.draft',
  /** Fixes the background location task collected while the app was away. */
  runBackgroundFixes: 'alli.run.bgfixes',
  garden: 'alli.garden.plots',
  /** Taps on each tree today, so closing the app mid-way keeps the count. */
  gardenTaps: 'alli.garden.taps',
  cart: 'alli.market.cart',
  walletAddress: 'alli.wallet.address',
  /** True once the walkthrough has been seen on this device. */
  onboarded: 'alli.onboarded',
  /** system | light | dark, from Account › App appearance. */
  themePreference: 'alli.settings.theme',
  /** "Don't show this again today" on the membership popup (`features/membership/notice.ts`). */
  membershipNotice: 'alli.membership.notice',
  /** A crash not yet sent to Error Logs (`services/errorReport.ts`). */
  pendingCrash: 'alli.error.crash',
} as const;
