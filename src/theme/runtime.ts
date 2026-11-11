import { useSyncExternalStore } from 'react';
import { StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

import { themes, type Scheme, type ThemeColors } from './themes';

/**
 * Which theme is showing. It lives outside React so that `colors` and `themed()` styles can be
 * read anywhere, including in code that is not a component.
 *
 * How a switch reaches the screen:
 *   1. `setScheme()` changes the value and notifies subscribers.
 *   2. Every route calls `useTheme()`, which subscribes it; the route re-renders, and with it
 *      everything it renders.
 *   3. During that render `colors.x` and `styles.x` resolve against the new theme.
 *
 * Two rules follow, and `routes.test.ts` checks the first:
 *   - every route under `app/` calls `useTheme()`;
 *   - a colour is never copied into a module-level constant (`const tint = colors.accent` would
 *     freeze the theme the app started in). Read `colors` inside a function, or use `themed()`.
 */
let scheme: Scheme = 'dark';
const listeners = new Set<() => void>();

export function getScheme(): Scheme {
  return scheme;
}

export function setScheme(next: Scheme): void {
  if (next === scheme) return;
  scheme = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The theme in force, and a subscription to it. Call it in every route, even if unused. */
export function useTheme(): { scheme: Scheme; colors: ThemeColors } {
  const current = useSyncExternalStore(subscribe, getScheme, getScheme);
  return { scheme: current, colors: themes[current] };
}

/** The current theme's colours. Always read a property at the point of use: `colors.text`. */
export const colors: ThemeColors = new Proxy({} as ThemeColors, {
  get: (_target, key) => themes[scheme][key as keyof ThemeColors],
});

type NamedStyles<T> = { [P in keyof T]: ViewStyle | TextStyle | ImageStyle };

/**
 * `StyleSheet.create` for styles that use colours. The factory runs once per theme, the first
 * time a style is read in it, so `styles.card` is always the card for the theme on screen.
 */
export function themed<T extends NamedStyles<T>>(factory: () => T): T {
  const sheets: Partial<Record<Scheme, T>> = {};
  const sheet = () => (sheets[scheme] ??= StyleSheet.create(factory()));
  return new Proxy({} as T, {
    get: (_target, key) => sheet()[key as keyof T],
    has: (_target, key) => key in sheet(),
    ownKeys: () => Reflect.ownKeys(sheet()),
    getOwnPropertyDescriptor: (_target, key) => Object.getOwnPropertyDescriptor(sheet(), key),
  });
}

/** The brand gradient, light end last: primary CTAs and the promo banner. */
export const gradient = {
  get primary(): readonly [string, string] {
    return [colors.primary, colors.primaryLight];
  },
};
