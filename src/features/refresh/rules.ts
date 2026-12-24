/** Pull to refresh in the site opened from a phone's home screen (PullToRefresh.web.tsx): the parts that need no browser. */

/** Pages a reload would harm: a run being counted, a game, the sign-in steps, and forms being filled in. */
const NO_PULL = /^\/(run\/(active|summary)|garden\/(minigame|unstake)|onboarding|sign-in|market\/checkout|wallet\/(send|transfer)|account\/(set-password|password|username|legacy))(\/|$)/;

export const canPull = (path: string) => !NO_PULL.test(path);

/** How far down the badge has to come before letting go refreshes, and the furthest it goes. */
export const PULL_AT = 64;
const PULL_MAX = 96;

/** The badge follows the finger at half its speed, and stops. */
export const pullDistance = (dy: number) => Math.max(0, Math.min(PULL_MAX, dy / 2));

/** A finger's first move starts a pull when it goes down more than sideways. */
export const startsPull = (dx: number, dy: number) => dy > 0 && dy > Math.abs(dx);
