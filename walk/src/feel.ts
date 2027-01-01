import { createStepDetector, STEP_DETECTOR } from '@/features/run/motionSteps';

/** Shorter than this is a hand that moves the phone, not somebody walking. */
const WALKING = 6;
/** The bounce, in m/s², from which steps are felt. Strolling with the phone in both hands gives about half a m/s². */
export const ENOUGH_BOUNCE = 0.35;
/** Steps come evenly, a hand does not: how far the gaps between them may differ from their average. */
const EVEN = 0.3;

export type Feeler = {
  /** Takes readings (ms, x, y, z, ms, x, …) and returns the new steps. */
  feel: (readings: readonly number[]) => number;
  /** The strongest bounce of the last seconds, m/s². */
  bounce: () => number;
};

/**
 * Steps felt in the movement of the phone. A step sensor reports up to ten seconds late, and nothing at all for the
 * first steps or a few steps across a room; this shows a walk while it happens.
 */
export function createFeeler(): Feeler {
  const detector = createStepDetector({ ...STEP_DETECTOR, gentleRise: ENOUGH_BOUNCE });
  let told = 0;
  /** Steps of this walk not given out yet, and the gaps between its last steps. */
  let held = 0;
  let gaps: number[] = [];
  let lastAt = -Infinity;
  return {
    bounce: () => detector.bounce,
    feel: (readings) => {
      let fresh = 0;
      for (let i = 0; i + 3 < readings.length; i += 4) {
        const [timestamp, x, y, z] = readings.slice(i, i + 4) as [number, number, number, number];
        const steps = detector.push({ timestamp, x, y, z }) - told;
        if (steps === 0) continue;
        told += steps;
        const gap = timestamp - lastAt;
        lastAt = timestamp;
        if (gap > STEP_DETECTOR.confirmWithinMs) {
          gaps = [];
          held = steps;
          continue;
        }
        gaps = [...gaps, gap].slice(-(WALKING - 2));
        held = Math.min(held + steps, WALKING);
        if (gaps.length < WALKING - 2 || !areEven(gaps)) continue;
        fresh += held;
        held = 0;
      }
      return fresh;
    },
  };
}

function areEven(gaps: readonly number[]): boolean {
  const mean = gaps.reduce((sum, g) => sum + g, 0) / gaps.length;
  return gaps.every((g) => Math.abs(g - mean) <= EVEN * mean);
}
