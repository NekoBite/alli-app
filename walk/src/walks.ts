import type { RunSession, RunSummary } from '@/features/run/types';
import { DAILY_STEP_GOAL } from '@/features/run/stepGoal';
import { dayKey } from '@/utils/time';

/** A walk as it is kept on the phone. Its route is stored apart, so opening the app does not read every route. */
export type SavedWalk = {
  id: string;
  startedAt: number;
  endedAt: number;
  distanceMetres: number;
  movingSeconds: number;
  steps: number;
};

export function toSaved(session: RunSession, now: number = Date.now()): SavedWalk {
  return {
    id: session.id,
    startedAt: session.startedAt,
    endedAt: session.endedAt ?? now,
    distanceMetres: Math.round(session.distanceMetres),
    movingSeconds: Math.round(session.movingSeconds),
    steps: Math.max(0, Math.floor(session.steps ?? 0)),
  };
}

/** The shape the shared report and calendar code reads. Nothing is ever earned, so those figures are zero. */
export function toSummary(walk: SavedWalk): RunSummary {
  return {
    ...walk,
    track: [],
    confirmed: true,
    reward: {
      distanceMetres: walk.distanceMetres,
      steps: walk.steps,
      eligibleSteps: walk.steps,
      stepsToday: walk.steps,
      questGoal: DAILY_STEP_GOAL,
      questCompleted: false,
      questPaid: false,
      shoeMultiplier: 1,
      baseStars: 0,
      stars: 0,
      flags: [],
    },
  };
}

export function stepsOn(walks: readonly SavedWalk[], day: string): number {
  return walks.reduce((sum, w) => (dayKey(new Date(w.startedAt)) === day ? sum + w.steps : sum), 0);
}

/** What storage held, without anything that is not a walk: a damaged entry must not take the rest with it. */
export function readWalks(stored: unknown): SavedWalk[] {
  if (!Array.isArray(stored)) return [];
  const number = (n: unknown) => typeof n === 'number' && Number.isFinite(n);
  return stored.filter(
    (w): w is SavedWalk =>
      !!w && typeof w.id === 'string' && number(w.startedAt) && number(w.endedAt) && number(w.distanceMetres) && number(w.movingSeconds) && number(w.steps),
  );
}
