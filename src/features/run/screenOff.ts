import { useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

/** Shorter gaps are a glance at a notification, not a locked phone. */
const MIN_GAP_MS = 15_000;

/**
 * Web only: the time a run spent with the page hidden (screen locked, another app on top). A browser sends no motion
 * while hidden, so those steps were not counted; the run screen says so. The phone app counts through a locked screen
 * and returns null.
 */
export function useScreenOffWhileRunning(running: boolean): { lastMs: number; totalMs: number } | null {
  const hiddenAt = useRef<number | null>(null);
  const [gaps, setGaps] = useState<{ lastMs: number; totalMs: number } | null>(null);
  useEffect(() => {
    if (Platform.OS !== 'web' || !running) return;
    const listener = AppState.addEventListener('change', (next) => {
      if (next !== 'active') {
        hiddenAt.current ??= Date.now();
      } else if (hiddenAt.current !== null) {
        const gap = Date.now() - hiddenAt.current;
        hiddenAt.current = null;
        if (gap >= MIN_GAP_MS) setGaps((g) => ({ lastMs: gap, totalMs: (g?.totalMs ?? 0) + gap }));
      }
    });
    return () => listener.remove();
  }, [running]);
  return gaps;
}

/** "12 min", "45 s". */
export function formatGap(ms: number): string {
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s} s` : `${Math.round(s / 60)} min`;
}
