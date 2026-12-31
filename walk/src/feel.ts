import { createStepDetector, STEP_DETECTOR } from '@/features/run/motionSteps';

/** Shorter than this is a hand that moves the phone, not somebody walking. */
const WALKING = 6;

/**
 * Steps felt in the movement of the phone. A step sensor reports up to ten seconds late, and nothing at all for the
 * first steps; this shows a walk while it happens. Give it readings (ms, x, y, z, ms, x, …) and it returns the new steps.
 */
export function createFeeler(): (readings: readonly number[]) => number {
  const detector = createStepDetector();
  let told = 0;
  let inARow = 0;
  let lastAt = -Infinity;
  return (readings) => {
    let fresh = 0;
    for (let i = 0; i + 3 < readings.length; i += 4) {
      const [timestamp, x, y, z] = readings.slice(i, i + 4) as [number, number, number, number];
      const steps = detector.push({ timestamp, x, y, z }) - told;
      if (steps === 0) continue;
      told += steps;
      if (timestamp - lastAt > STEP_DETECTOR.confirmWithinMs) inARow = 0;
      lastAt = timestamp;
      const before = inARow;
      inARow += steps;
      if (inARow >= WALKING) fresh += before >= WALKING ? steps : inARow;
    }
    return fresh;
  };
}
