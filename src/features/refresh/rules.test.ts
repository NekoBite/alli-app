import { canPull, PULL_AT, pullDistance, startsPull } from './rules';

describe('pull to refresh', () => {
  it('works on the pages members read, and never where a reload loses something', () => {
    for (const p of ['/', '/garden', '/garden/stake', '/run', '/run/history', '/wallet', '/account/balance', '/notifications']) expect(canPull(p)).toBe(true);
    for (const p of ['/run/active', '/run/summary', '/garden/minigame/rain', '/garden/unstake/4', '/onboarding/username', '/sign-in', '/market/checkout', '/wallet/send', '/wallet/transfer', '/account/password']) expect(canPull(p)).toBe(false);
  });

  it('starts on a downward move only, and needs a real pull', () => {
    expect(startsPull(2, 10)).toBe(true);
    expect(startsPull(12, 10)).toBe(false); // a sideways swipe between trees
    expect(startsPull(0, -10)).toBe(false);
    expect(pullDistance(60)).toBeLessThan(PULL_AT);
    expect(pullDistance(140)).toBeGreaterThanOrEqual(PULL_AT);
    expect(pullDistance(2000)).toBe(pullDistance(1000));
  });
});
