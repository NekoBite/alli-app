/**
 * "Continue with Google" in the phone app, on the live ALLI Run back end.
 *
 * The web build sends the whole page to the server's Google flow and gets the session cookie on the
 * way back. A phone app cannot see a cookie set in the system browser, so instead:
 *
 * 1. the app makes a PKCE pair and opens `<server>/api/auth/google?app=1&cc=<challenge>` in an auth
 *    browser session (Custom Tabs / ASWebAuthenticationSession);
 * 2. the server runs Google as usual, then sends the browser to `alli://auth?c=<one-time code>`
 *    (or `alli://auth?e=<reason>` if it did not complete), which closes the browser;
 * 3. the app swaps the code plus its verifier for a session token (`exchangeGoogleCode`).
 *
 * The verifier never leaves the app until that last call, so a code caught by another app that
 * claims alli:// is useless to it. The server's Web OAuth client is reused: no new Google clients.
 */
import { encodeBase64, randomBytes, sha256, toUtf8Bytes } from 'ethers';
import * as WebBrowser from 'expo-web-browser';

import { env } from '@/config/env';
import type { AuthSession } from '@/services/api';
import { exchangeGoogleCode, GOOGLE_ERRORS, googleSignInUrl } from '@/services/api/allirun';

/** Where the server sends the app back to. Must match the server's APP_RETURN_URL and app.json `scheme`. */
export const APP_RETURN_URL = 'alli://auth';

const base64url = (bytes: Uint8Array | string) =>
  encodeBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** RFC 7636 S256: a 43-character verifier and its challenge. */
export function pkcePair(): { verifier: string; challenge: string } {
  const verifier = base64url(randomBytes(32));
  return { verifier, challenge: base64url(sha256(toUtf8Bytes(verifier))) };
}

/** The query of alli://auth?…, read by hand (React Native's URL has not always had searchParams). */
export function returnParams(url: string): Record<string, string> {
  const query = url.split('#')[0]!.split('?')[1] ?? '';
  const out: Record<string, string> = {};
  for (const part of query.split('&')) {
    if (!part) continue;
    const [k, v = ''] = part.split('=');
    out[decodeURIComponent(k!)] = decodeURIComponent(v.replace(/\+/g, ' '));
  }
  return out;
}

/**
 * Runs the round trip. Resolves to the new session, or null when the member closed the browser.
 * Throws with a member-facing message when the server refused (staff, suspended, invite only…).
 */
export async function signInWithGoogleInApp(ref?: string): Promise<AuthSession | null> {
  const { verifier, challenge } = pkcePair();
  const result = await WebBrowser.openAuthSessionAsync(`${env.apiUrl}${googleSignInUrl(ref, challenge)}`, APP_RETURN_URL);
  if (result.type !== 'success') return null;
  const { c, e } = returnParams(result.url);
  if (e) {
    if (e === 'google_cancelled') return null;
    throw new Error(GOOGLE_ERRORS[e] ?? GOOGLE_ERRORS.google_failed);
  }
  if (!c) throw new Error(GOOGLE_ERRORS.google_failed);
  return exchangeGoogleCode(c, verifier);
}
