/**
 * The web build's step counter: the phone's accelerometer, through the browser's `devicemotion`
 * events, counted by `motionSteps.ts`. Same shape as expo-sensors' Pedometer, so the run screen does
 * not know the difference.
 *
 * - iPhone (Safari, iOS 13+): motion access must be asked from a tap. `primeStepCounter` does that and
 *   is called by the Start run button before anything else.
 * - Android (Chrome): no prompt; the page must be served over HTTPS, which the live site is.
 * - A computer has no motion sensor and fires no readings: the probe below says so, and the screen
 *   explains it.
 *
 * The page also holds a screen wake lock while counting, where the browser offers one: a phone that
 * locks its screen stops sending motion to the page.
 */
import { createStepDetector } from './motionSteps';

export type StepSubscription = { remove: () => void };

type Permission = 'granted' | 'denied' | 'unknown';
let permission: Permission = 'unknown';
let asking: Promise<boolean> | null = null;

type MotionEventCtor = { requestPermission?: () => Promise<'granted' | 'denied'> };
type Win = {
  DeviceMotionEvent?: MotionEventCtor;
  addEventListener: (type: string, fn: (e: DeviceMotionEvent) => void) => void;
  removeEventListener: (type: string, fn: (e: DeviceMotionEvent) => void) => void;
  isSecureContext?: boolean;
};
const win = (): Win | null => (typeof window === 'undefined' ? null : (window as unknown as Win));

export function primeStepCounter(): Promise<boolean> {
  const w = win();
  if (!w?.DeviceMotionEvent) return Promise.resolve(false);
  if (permission !== 'unknown') return Promise.resolve(permission === 'granted');
  const ask = w.DeviceMotionEvent.requestPermission;
  if (typeof ask !== 'function') {
    permission = 'granted'; // Android and older iOS: no prompt.
    return Promise.resolve(true);
  }
  asking ??= ask
    .call(w.DeviceMotionEvent)
    .then((r) => (permission = r === 'granted' ? 'granted' : 'denied') === 'granted')
    .catch(() => {
      // Called outside a tap: leave it unknown so the next tap can ask again.
      asking = null;
      return false;
    });
  return asking;
}

/** Waits briefly for one real reading: a computer's browser has the API but no sensor behind it. */
function probe(ms = 1500): Promise<boolean> {
  const w = win();
  if (!w) return Promise.resolve(false);
  return new Promise((resolve) => {
    const done = (ok: boolean) => {
      w.removeEventListener('devicemotion', on);
      clearTimeout(timer);
      resolve(ok);
    };
    const on = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity;
      if (a && a.x !== null && a.y !== null && a.z !== null) done(true);
    };
    const timer = setTimeout(() => done(false), ms);
    w.addEventListener('devicemotion', on);
  });
}

type WakeLock = { release: () => Promise<void> };
async function holdScreenOn(): Promise<WakeLock | null> {
  const nav = (typeof navigator === 'undefined' ? null : navigator) as
    | (Navigator & { wakeLock?: { request: (type: 'screen') => Promise<WakeLock> } })
    | null;
  try {
    return (await nav?.wakeLock?.request('screen')) ?? null;
  } catch {
    return null;
  }
}

export const Pedometer = {
  async isAvailableAsync(): Promise<boolean> {
    const w = win();
    if (!w?.DeviceMotionEvent) return false;
    // A tap may have just asked (Start, Resume): wait for the answer.
    if (asking) await asking;
    if (permission === 'denied') return false;
    // iOS sends nothing until access is granted; that is asked from the Start tap.
    if (permission === 'unknown' && typeof w.DeviceMotionEvent.requestPermission === 'function') return false;
    return probe();
  },

  async requestPermissionsAsync(): Promise<{ granted: boolean }> {
    return { granted: await primeStepCounter() };
  },

  watchStepCount(callback: (result: { steps: number }) => void): StepSubscription {
    const w = win();
    if (!w) return { remove: () => undefined };
    const detector = createStepDetector();
    let reported = 0;
    const on = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity;
      if (!a || a.x === null || a.y === null || a.z === null) return;
      const steps = detector.push({ timestamp: e.timeStamp || performance.now(), x: a.x, y: a.y, z: a.z });
      if (steps !== reported) {
        reported = steps;
        callback({ steps });
      }
    };
    w.addEventListener('devicemotion', on);
    let lock: WakeLock | null = null;
    let removed = false;
    void holdScreenOn().then((l) => (removed ? void l?.release() : (lock = l)));
    return {
      remove() {
        removed = true;
        w.removeEventListener('devicemotion', on);
        void lock?.release().catch(() => undefined);
        lock = null;
      },
    };
  },

  /** The browser keeps no step history: there is nothing to backfill from. */
  async getStepCountAsync(_start: Date, _end: Date): Promise<{ steps: number }> {
    return { steps: 0 };
  },
};
