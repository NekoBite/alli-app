/**
 * Where "back" goes on a screen that may have nothing to go back to.
 *
 * On web a page can be opened directly (a bookmark, a link, or a refresh), and then the router's
 * stack has a single entry: `router.back()` is a silent no-op and the header arrow looks dead. The
 * same page reached by pushing from a previous screen must still go back to it.
 */
import { goBack } from './back';

/** A fake expo-router router that records what `goBack` asked it to do. */
function fakeRouter(canGoBack: boolean) {
  const calls: string[] = [];
  return {
    calls,
    router: {
      canGoBack: () => canGoBack,
      back: () => calls.push('back'),
      replace: (href: string) => calls.push(`replace:${href}`),
    },
  };
}

describe('goBack', () => {
  it('goes back when the router has history', () => {
    const { calls, router } = fakeRouter(true);
    goBack(router);
    expect(calls).toEqual(['back']);
  });

  it('opens the tabs root when there is no history (direct open or reload)', () => {
    const { calls, router } = fakeRouter(false);
    goBack(router);
    expect(calls).toEqual(['replace:/(tabs)']);
  });

  it('uses the screen fallback, not the tabs root, when one is given', () => {
    const { calls, router } = fakeRouter(false);
    goBack(router, '/wallet');
    expect(calls).toEqual(['replace:/wallet']);
  });

  it('never replaces the screen when it can just go back', () => {
    const { calls, router } = fakeRouter(true);
    goBack(router, '/wallet');
    expect(calls).toEqual(['back']);
  });
});
