import { create } from 'zustand';

import { KEYS, kv } from '@/services/storage/kv';
import type { ThemePreference } from './theme';

export { resolveScheme, THEME_OPTIONS, type ThemePreference } from './theme';

type SettingsState = {
  /** False until the stored choices have been read, so the first frame is already in the right theme. */
  ready: boolean;
  themePreference: ThemePreference;
  /** True once the walkthrough has been finished or skipped on this device. */
  walkthroughSeen: boolean;
  load: () => Promise<void>;
  setThemePreference: (preference: ThemePreference) => void;
  finishWalkthrough: () => void;
};

const isPreference = (value: unknown): value is ThemePreference =>
  value === 'system' || value === 'light' || value === 'dark';

export const useSettingsStore = create<SettingsState>((set) => ({
  ready: false,
  themePreference: 'system',
  walkthroughSeen: false,

  async load() {
    try {
      const [theme, seen] = await Promise.all([kv.get<unknown>(KEYS.themePreference), kv.get<boolean>(KEYS.onboarded)]);
      set({ themePreference: isPreference(theme) ? theme : 'system', walkthroughSeen: seen === true, ready: true });
    } catch {
      // Storage that cannot be read is not worth a blank screen: start from the defaults.
      set({ ready: true });
    }
  },

  setThemePreference(themePreference) {
    set({ themePreference });
    void kv.set(KEYS.themePreference, themePreference).catch(() => undefined);
  },

  finishWalkthrough() {
    set({ walkthroughSeen: true });
    void kv.set(KEYS.onboarded, true).catch(() => undefined);
  },
}));
