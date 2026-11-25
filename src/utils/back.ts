/**
 * Where "back" goes on a screen that may have nothing to go back to.
 *
 * The header arrow exists on every pushed screen, and on native there is always a previous screen
 * to return to. On the web there may not be: a page can be opened directly (a bookmark, an emailed
 * link) or the browser can be refreshed on it, and then the router's stack holds that one route.
 * `router.back()` is a silent no-op there, so the arrow looks dead — which is exactly what members
 * reported. Fall back to the tabs root instead, the way `ComingSoon` already did.
 *
 * The router is injected (not imported) so this decision stays unit-testable without a renderer.
 */

/** The part of expo-router's `router` this needs. Method syntax keeps it assignable to the real one. */
export type BackRouter = {
  canGoBack(): boolean;
  back(): void;
  replace(href: string): void;
};

/** Where the arrow goes when there is no screen to go back to. */
export const BACK_FALLBACK = '/(tabs)';

export function goBack(router: BackRouter, fallback: string = BACK_FALLBACK): void {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
