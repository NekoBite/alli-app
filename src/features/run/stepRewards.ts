/**
 * Step rewards on the live ALLI APP back end: every `stepsPerReward` steps (200 at launch) is one reward,
 * which uses one run cycle and pays the shoe tier's stars. Steps short of a whole reward are saved for the
 * next run. A run can pay at most as many rewards as the member has run cycles, and at most what the tier's
 * daily star limit leaves; once it cannot pay more, the app stops it.
 *
 * The server pays the run when it stops and its numbers win; this is the same rule, so the run screen can
 * count stars live without a round trip. Pure, tested in stepRewards.test.ts.
 */

/** The rules a run started with, from the server's answer to "start". */
export type StepRewardRules = {
  /** The server's id for this run. */
  serverRunId: string;
  stepsPerReward: number;
  starsPerReward: number;
  /** Steps saved from earlier runs, counted towards this one. */
  carryStart: number;
  /** Run cycles the member had when the run started: the most rewards it can pay. */
  runCycles: number;
  /** Stars the daily limit still allows today; null when the tier has no daily limit. */
  dailyStarsLeft: number | null;
};

export type StepRewardLimit = 'out_of_cycles' | 'daily_limit';

export type LiveStepReward = {
  /** Whole rewards earned so far (each uses one run cycle). */
  rewards: number;
  stars: number;
  /** Run cycles left once this run is paid. */
  cyclesLeft: number;
  /** Steps towards the next star, and how many it needs. */
  stepsIntoNext: number;
  stepsToNext: number;
  /** True once the run cannot pay any more: the app stops it. */
  limitReached: boolean;
  limit: StepRewardLimit | null;
};

export function liveStepReward(rules: StepRewardRules, steps: number): LiveStepReward {
  const per = Math.max(1, rules.stepsPerReward);
  const pool = rules.carryStart + Math.max(0, Math.floor(steps));
  const earned = Math.floor(pool / per);
  const byDaily = rules.dailyStarsLeft === null ? Infinity : Math.floor(rules.dailyStarsLeft / Math.max(1, rules.starsPerReward));
  const room = Math.min(rules.runCycles, byDaily);
  const rewards = Math.min(earned, room);
  const limitReached = earned >= room;
  return {
    rewards,
    stars: rewards * rules.starsPerReward,
    cyclesLeft: rules.runCycles - rewards,
    stepsIntoNext: limitReached ? per : pool % per,
    stepsToNext: limitReached ? 0 : per - (pool % per),
    limitReached,
    limit: limitReached ? (rules.runCycles <= byDaily ? 'out_of_cycles' : 'daily_limit') : null,
  };
}

/**
 * How many more steps the member's run cycles can pay stars for: one run cycle per `stepsPerReward` steps, less the
 * steps already saved towards the next star. 1,000 run cycles at 200 steps each is 200,000 steps; a run of 20,000
 * steps uses 100 of them, leaving 180,000. Null where the back end does not pay stars per steps.
 */
export function stepAllowance(
  runCycles: number,
  rules: { stepsPerReward: number; stepCarry?: number } | undefined,
): number | null {
  if (!rules || !(rules.stepsPerReward > 0)) return null;
  return Math.max(0, Math.floor(runCycles) * rules.stepsPerReward - Math.max(0, Math.floor(rules.stepCarry ?? 0)));
}

/** What the server paid when the run stopped. */
export type StepRewardResult = {
  /** Steps the server credited (at most a person's walking pace for the time the run took). */
  stepsCredited: number;
  carryStart: number;
  rewards: number;
  stars: number;
  /** Steps saved for the next run. */
  carry: number;
  stepsPerReward: number;
  /** Run cycles and stars after the run. */
  runCycles: number;
  totalStars: number;
  endReason: 'stopped' | StepRewardLimit | 'expired' | 'replaced' | string;
};

/** One line for why the run stopped, when it was not the member's own choice. */
export function explainEnd(reason: StepRewardResult['endReason']): string | null {
  switch (reason) {
    case 'out_of_cycles':
      return 'You used your last run cycle, so the run stopped and your stars were collected.';
    case 'daily_limit':
      return 'You reached today’s star limit, so the run stopped and your stars were collected. Run again tomorrow.';
    default:
      return null;
  }
}
