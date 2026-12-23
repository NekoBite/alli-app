/**
 * The browsers built into other apps. Google refuses to sign anyone in there, so the live site gets people out:
 * - LINE opens an address in the phone's own browser when it ends with `openExternalBrowser=1`, so a signed-out visitor
 *   is sent there as the page opens.
 * - Facebook, Messenger, Instagram and X have nothing like it. The sign-in screen offers a way out instead of Google.
 */
import { Platform } from 'react-native';

export type InAppBrowser = 'LINE' | 'Facebook' | 'Messenger' | 'Instagram' | 'X';

const LINE_EXIT = 'openExternalBrowser=1';

type Page = {
  location?: { href: string; origin: string; assign: (url: string) => void };
  navigator?: { userAgent?: string };
};
const page = globalThis as unknown as Page;

/** Which app's browser this is, from the name it gives itself. Null in an ordinary browser. */
export function inAppBrowser(userAgent: string): InAppBrowser | null {
  if (/\bLine\/\d/i.test(userAgent)) return 'LINE';
  if (/\bInstagram\b/i.test(userAgent)) return 'Instagram';
  if (/FBAN\/Messenger|FB_IAB\/(MESSENGER|Orca)|Orca-Android/i.test(userAgent)) return 'Messenger';
  if (/\bFB_IAB\b|\bFBAN\b|\bFBAV\b/i.test(userAgent)) return 'Facebook';
  if (/\bTwitter(Android| for )/i.test(userAgent)) return 'X';
  return null;
}

const userAgent = () => (Platform.OS === 'web' ? (page.navigator?.userAgent ?? '') : '');

export const currentInAppBrowser = () => inAppBrowser(userAgent());

/** The same address, asking LINE for the phone's browser. Null when it already asks: LINE ignored it, so do not loop. */
export function lineExitUrl(href: string): string | null {
  if (href.includes(LINE_EXIT)) return null;
  const [address, hash] = href.split('#');
  return `${address}${address!.includes('?') ? '&' : '?'}${LINE_EXIT}${hash ? `#${hash}` : ''}`;
}

/** Android opens an `intent:` address in the default browser. iPhones have no equivalent. */
export const androidExitUrl = (href: string) =>
  `intent://${href.replace(/^https?:\/\//, '').split('#')[0]}#Intent;scheme=https;action=android.intent.action.VIEW;end`;

// Read as the page opens: an invite link (/r/<code>) is turned into /sign-in moments later, and the invite would be lost.
const openedAt = Platform.OS === 'web' ? (page.location?.href ?? '') : '';

/** In LINE, moves a visitor who is not signed in to the phone's browser, on the address they opened. */
export function leaveLine(): void {
  if (currentInAppBrowser() !== 'LINE') return;
  const url = openedAt && lineExitUrl(openedAt);
  if (url) page.location?.assign(url);
}

/** The address to carry on from in another browser, keeping the invite. */
export const signInAddress = (referralCode?: string) =>
  `${page.location?.origin ?? ''}${referralCode ? `/r/${encodeURIComponent(referralCode)}` : '/sign-in'}`;

/** What "Open in my browser" goes to. Null where only the app's own menu can do it (iPhone). */
export function exitUrl(browser: InAppBrowser, address: string, agent = userAgent()): string | null {
  if (browser === 'LINE') return lineExitUrl(address);
  return /Android/i.test(agent) ? androidExitUrl(address) : null;
}

export const goTo = (url: string) => page.location?.assign(url);
