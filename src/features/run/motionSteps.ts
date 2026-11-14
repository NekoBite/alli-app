/**
 * Step detection from raw accelerometer readings, for devices whose system step counter the app
 * cannot reach: a phone's browser. The native app reads the OS pedometer instead (iOS CoreMotion,
 * Android's step counter), which does the same thing in the motion coprocessor.
 *
 * Works from the bounce of each step, not from movement across the ground, so walking on the spot
 * or round a small room counts, and GPS plays no part. Pure: readings in, a running total out. No
 * clock, no sensor, no React, so it is tested with synthetic motion (motionSteps.test.ts).
 *
 * The method:
 *   1. |a| — the length of the acceleration vector including gravity. Independent of how the phone is
 *      held, so hand, pocket and armband all work.
 *   2. Gravity (≈ 9.81 m/s²) is removed with a slow running average, leaving the bounce.
 *   3. A short smoothing pass removes sensor jitter.
 *   4. A step is a rise above `riseThreshold` after the signal has fallen below `fallThreshold`: one
 *      count per bounce, however long the peak lasts (hysteresis).
 *   5. Steps closer together than `minStepMs` are one step (no one walks faster than 4 steps a
 *      second), and a lone bump is not a step: a step only counts once another follows within
 *      `confirmWithinMs`. Walking is a rhythm; a knock on the table is not.
 */

export type MotionReading = {
  /** ms. Any monotonic clock. */
  timestamp: number;
  /** Acceleration including gravity, m/s², device axes. */
  x: number;
  y: number;
  z: number;
};

export type StepDetectorConfig = {
  /** Above the gravity baseline, m/s², for the bounce to count as a step. */
  riseThreshold: number;
  /** The signal must come back down below this (m/s², relative to gravity) before the next step. */
  fallThreshold: number;
  /** Fastest cadence: 250 ms is 4 steps a second, beyond a sprint. */
  minStepMs: number;
  /** A step after a pause counts only when the next one follows within this. */
  confirmWithinMs: number;
  /** Time constant of the gravity baseline, ms. Long enough to ignore a step, short enough to follow a turn. */
  gravityMs: number;
  /** Time constant of the jitter smoothing, ms. */
  smoothMs: number;
};

export const STEP_DETECTOR: StepDetectorConfig = {
  riseThreshold: 1.0,
  fallThreshold: -0.3,
  minStepMs: 250,
  confirmWithinMs: 2000,
  gravityMs: 1200,
  smoothMs: 60,
};

export type StepDetector = {
  /** Feeds one reading. Returns the running total of counted steps. */
  push(reading: MotionReading): number;
  readonly steps: number;
};

const GRAVITY = 9.80665;

export function createStepDetector(config: StepDetectorConfig = STEP_DETECTOR): StepDetector {
  let gravity = GRAVITY;
  let smooth = 0;
  let lastTime: number | null = null;
  let armed = true;
  let lastStepAt = -Infinity;
  /** A step after a pause, held until the next one confirms it is walking. */
  let pendingAt: number | null = null;
  let steps = 0;

  // Exponential smoothing whose weight follows the real gap between readings, so the detector
  // behaves the same at 30 Hz and 120 Hz.
  const weight = (dt: number, tau: number) => 1 - Math.exp(-dt / tau);

  return {
    get steps() {
      return steps;
    },
    push({ timestamp, x, y, z }) {
      if (![timestamp, x, y, z].every(Number.isFinite)) return steps;
      const magnitude = Math.sqrt(x * x + y * y + z * z);
      if (lastTime === null) {
        // Start from what the phone reports at rest, not from textbook gravity: sensors are biased.
        gravity = magnitude;
        lastTime = timestamp;
        return steps;
      }
      const dt = Math.min(Math.max(timestamp - lastTime, 0), 500);
      lastTime = timestamp;
      if (dt === 0) return steps;

      gravity += weight(dt, config.gravityMs) * (magnitude - gravity);
      smooth += weight(dt, config.smoothMs) * (magnitude - gravity - smooth);

      if (smooth < config.fallThreshold) armed = true;
      if (!armed || smooth < config.riseThreshold || timestamp - lastStepAt < config.minStepMs) return steps;

      armed = false;
      const rhythm = timestamp - lastStepAt <= config.confirmWithinMs;
      lastStepAt = timestamp;
      if (rhythm) {
        // Walking: this step counts, and so does the one it confirms.
        steps += pendingAt !== null ? 2 : 1;
        pendingAt = null;
      } else {
        pendingAt = timestamp;
      }
      return steps;
    },
  };
}
