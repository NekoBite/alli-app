import { useEffect, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

/** How long the end of a run plays: the route and its figure finish together. */
export const REPLAY_MS = 1800;

/** Counts from 0 to `to`, whole numbers only. With reduced motion it is simply `to`. */
export function useCountUp(to: number, ms: number = REPLAY_MS): number {
  const still = useReducedMotion();
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (still) return;
    let frame = 0;
    let began = 0;
    const tick = (now: number) => {
      if (!began) began = now;
      const f = Math.min(1, (now - began) / ms);
      setValue(Math.round(to * (1 - (1 - f) ** 3)));
      if (f < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [to, ms, still]);
  return still ? to : value;
}
