/**
 * Sends the app's own failures to the live ALLI APP back end, where staff read them (back office, Error Logs).
 * Only the `allirun` builds report: the demo and mock builds have no server to report to.
 *
 * Reporting never throws and never shows anything. What is sent: the error's message and stack, the screen's route
 * pattern, the platform and the app version. Never request bodies or anything the member typed.
 */
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { isAllirun } from '@/config/env';
import { ApiError, request } from '@/services/api/client';
import { noteError } from '@/services/recentErrors';
import { KEYS, kv } from '@/services/storage/kv';

/** `crash` closes the phone app; `render` is a screen that failed to draw; `handled` was recovered from. */
export type ErrorKind = 'crash' | 'render' | 'unhandled' | 'handled';

type Report = {
  message: string;
  stack?: string;
  kind: ErrorKind;
  platform: string;
  screen: string;
  version?: string;
};

/** A broken screen can fail on every frame: each problem is sent once, and only so many per launch. */
const MAX_PER_LAUNCH = 10;
const sent = new Set<string>();
let screen = '/';

/** The route pattern of the screen on show (`/market/product/[id]`), so reports say where without saying which. */
export function setErrorScreen(route: string): void {
  screen = route;
}

/**
 * Not the app's fault, so not worth a line: the server's own refusals (its failures it logs itself), a phone with no
 * signal, a cancelled request, and browser noise from other people's scripts.
 */
function isNoise(error: unknown, message: string): boolean {
  if (error instanceof ApiError) return true;
  if (error instanceof Error && error.name === 'AbortError') return true;
  return /Failed to fetch|Network request failed|NetworkError|Load failed|^Script error\.?$|ResizeObserver loop/i.test(message);
}

/**
 * Facebook, Instagram and Messenger run scripts of their own in every page opened inside them. Those fail when the
 * window closes, and reach the page's handlers as if they were the app's.
 */
const isForeign = (error: unknown) =>
  error instanceof Error && (/\biabjs:\/\//.test(error.stack ?? '') || /Java object is gone/.test(error.message));

function describe(error: unknown, kind: ErrorKind): Report | null {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  if (isNoise(error, error instanceof Error ? error.message : message)) return null;
  return {
    message: message.slice(0, 500),
    stack: error instanceof Error ? error.stack?.slice(0, 6000) : undefined,
    kind,
    platform: Platform.OS,
    screen,
    version: Constants.expoConfig?.version,
  };
}

const send = (report: Report) => request<void>('/api/client-errors', { method: 'POST', body: report });

export async function reportError(error: unknown, kind: ErrorKind = 'unhandled'): Promise<void> {
  try {
    if (!isAllirun || isForeign(error)) return;
    // Server refusals are already noted by the client; everything else is noted here, noise or not.
    if (!(error instanceof ApiError)) noteError(`${screen}: ${error instanceof Error ? error.message : String(error)}`);
    const report = describe(error, kind);
    if (!report || sent.has(report.message) || sent.size >= MAX_PER_LAUNCH) return;
    sent.add(report.message);
    // A crash takes the app with it, usually before a request finishes: keep it for the next launch first.
    if (kind === 'crash') await kv.set(KEYS.pendingCrash, report);
    await send(report);
    if (kind === 'crash') await kv.remove(KEYS.pendingCrash);
  } catch {
    // Nothing to do: failing to report must not become another error.
  }
}

async function sendPendingCrash(): Promise<void> {
  try {
    const report = await kv.get<Report>(KEYS.pendingCrash);
    if (!report) return;
    await send(report);
    await kv.remove(KEYS.pendingCrash);
  } catch {
    // Still offline: it stays for the launch after this one.
  }
}

type NativeHandler = (error: unknown, isFatal?: boolean) => void;
type ErrorUtilsLike = { getGlobalHandler(): NativeHandler; setGlobalHandler(handler: NativeHandler): void };

let installed = false;

/** Catches what nothing else did. Called once, as the app starts. */
export function installErrorReporting(): void {
  if (installed || !isAllirun) return;
  installed = true;

  if (Platform.OS === 'web') {
    // Absent while the web build is pre-rendered without a browser.
    if (typeof window === 'undefined' || !window.addEventListener) return;
    window.addEventListener('error', (event: ErrorEvent) => {
      // Browser extensions run in the page too; their errors are not ours.
      if (/^(chrome|moz|safari-web)-extension:/.test(event.filename ?? '')) return;
      void reportError(event.error ?? event.message);
    });
    window.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => void reportError(event.reason));
    return;
  }

  const utils = (globalThis as { ErrorUtils?: ErrorUtilsLike }).ErrorUtils;
  if (utils) {
    const previous = utils.getGlobalHandler();
    utils.setGlobalHandler((error, isFatal) => {
      if (!isFatal) {
        void reportError(error);
        previous(error, isFatal);
        return;
      }
      // Give the crash a moment to reach the phone's storage before the previous handler closes the app.
      let closed = false;
      const close = () => {
        if (closed) return;
        closed = true;
        previous(error, isFatal);
      };
      setTimeout(close, 1000);
      void reportError(error, 'crash').then(close);
    });
  }
  void sendPendingCrash();
}
