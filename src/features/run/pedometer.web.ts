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
 * A browser sends no motion at all while the screen is off, and keeps no step history to read back
 * afterwards, so a web page cannot count steps through a locked screen (the phone app can: it reads
 * the phone's own step count). What the page does is stop the screen locking while it counts:
 *   - a screen wake lock, taken again each time the page comes back (the browser drops it whenever the
 *     page is hidden, so one screen-off used to end it for the rest of the run);
 *   - on an iPhone, also a tiny muted looping video: home-screen apps before iOS 18.4 accept the wake
 *     lock request and then ignore it, while a playing video keeps the screen on.
 * Pressing the side button still locks the phone; the run screen then says steps were missed.
 */
import { KEEP_AWAKE_VIDEO } from './keepAwakeVideo';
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

type WakeLock = { release: () => Promise<void>; released?: boolean; addEventListener?: (type: 'release', fn: () => void) => void };
type WakeNavigator = Navigator & { wakeLock?: { request: (type: 'screen') => Promise<WakeLock> }; standalone?: boolean };

/** iPhone or iPad (an iPad's Safari says it is a Mac, but a Mac has no touch screen). */
function isIOS(nav: WakeNavigator): boolean {
  return /iP(hone|ad|od)/.test(nav.userAgent) || (nav.platform === 'MacIntel' && (nav.maxTouchPoints ?? 0) > 1);
}

/**
 * Keeps the screen on until `release`: the wake lock, asked for again whenever the page is shown again, and on an
 * iPhone a muted looping video as well (see the top of this file).
 */
export function keepScreenOn(): { release: () => void } {
  if (typeof document === 'undefined' || typeof navigator === 'undefined') return { release: () => undefined };
  const nav = navigator as WakeNavigator;
  let lock: WakeLock | null = null;
  let video: HTMLVideoElement | null = null;
  let released = false;

  const playVideo = () => {
    if (!video) {
      video = document.createElement('video');
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.setAttribute('playsinline', '');
      video.setAttribute('muted', '');
      video.setAttribute('aria-hidden', 'true');
      video.src = KEEP_AWAKE_VIDEO;
      Object.assign(video.style, { position: 'fixed', width: '1px', height: '1px', opacity: '0', pointerEvents: 'none', left: '0', top: '0' });
      document.body.appendChild(video);
    }
    void video.play().catch(() => undefined);
  };

  const acquire = async () => {
    if (released || document.visibilityState !== 'visible') return;
    if (isIOS(nav)) playVideo();
    if (lock && !lock.released) return;
    try {
      const next = (await nav.wakeLock?.request('screen')) ?? null;
      if (released) {
        void next?.release().catch(() => undefined);
        return;
      }
      lock = next;
      lock?.addEventListener?.('release', () => (lock = null));
      if (!lock) playVideo(); // no wake lock at all: the video is the only way
    } catch {
      playVideo();
    }
  };

  const onVisible = () => {
    if (document.visibilityState === 'visible') void acquire();
  };
  document.addEventListener('visibilitychange', onVisible);
  void acquire();

  return {
    release() {
      released = true;
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release().catch(() => undefined);
      lock = null;
      if (video) {
        video.pause();
        video.removeAttribute('src');
        video.remove();
        video = null;
      }
    },
  };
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
    const screen = keepScreenOn();
    return {
      remove() {
        w.removeEventListener('devicemotion', on);
        screen.release();
      },
    };
  },

  /** The browser keeps no step history: there is nothing to backfill from. */
  async getStepCountAsync(_start: Date, _end: Date): Promise<{ steps: number }> {
    return { steps: 0 };
  },
};
