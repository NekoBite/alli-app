import type { Scheme } from '@/theme';

/** What the member chose under Account › App appearance. `system` follows the phone. */
export type ThemePreference = 'system' | 'light' | 'dark';

export const THEME_OPTIONS: readonly { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System default' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

/** The theme to draw: the member's choice, or the phone's when they left it to the system. */
export function resolveScheme(preference: ThemePreference, system: string | null | undefined): Scheme {
  if (preference !== 'system') return preference;
  return system === 'light' ? 'light' : 'dark';
}
