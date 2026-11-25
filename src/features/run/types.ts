import type { StepRewardResult } from './stepRewards';
export type GeoPoint = {
  latitude: number;
  longitude: number;
  /** ms since epoch. */
  timestamp: number;
  /** Horizontal accuracy in metres, as reported by the OS. */
  accuracy?: number;
  /** m/s, from the OS where available. */
  speed?: number;
  altitude?: number;
};

export type RunStatus = 'idle' | 'running' | 'paused' | 'finished';

/**
 * The pedometer's running total for the run, at a moment in time.
 *
 * Samples rather than one figure so the server can re-credit the run itself and
 * bound the cadence of each window, instead of trusting a total. See
 * `creditStepSamples`.
 */
export type StepSample = {
  /** ms since epoch. */
  timestamp: number;
  /** Steps reported since the run started — non-decreasing. */
  steps: number;
};

export type RunSession = {
  id: string;
  startedAt: number;
  endedAt?: number;
  /**
   * Accepted GPS fixes, already filtered for accuracy. Optional in practice: a run without location
   * permission, or somewhere GPS sees no movement, has an empty or short track and still counts.
   */
  track: GeoPoint[];
  /** Metres, summed from accepted points only. Shown, never paid. */
  distanceMetres: number;
  /** Seconds of movement — paused and stationary time excluded. */
  movingSeconds: number;
  /**
   * Steps the pedometer reported, within the cadence limit — see `steps.ts`. This is what the quest
   * counts. A preview: the server re-credits from `stepSamples`.
   */
  steps?: number;
  /** Raw pedometer totals over the run, for the server to re-credit. */
  stepSamples?: StepSample[];
  /** The server's id for the run, where the back end opens a run when it starts (the live ALLI APP site). */
  serverRunId?: string;
};

/**
 * Why a run added nothing. Surfaced to the user verbatim.
 *
 * There used to be GPS-based flags (pace, stride, minimum distance, poor fixes) that zeroed a run.
 * They are gone: steps are credited as the pedometer reports them, whatever GPS made of the walk.
 */
export type RewardFlag = 'no-steps';

export type RewardBreakdown = {
  /** GPS distance in metres. Measured and shown; never paid and never used to judge the run. */
  distanceMetres: number;
  /** Steps the run was credited with. */
  steps: number;
  /** Steps that counted towards the quest. Equal to `steps` now that no check can zero a run. */
  eligibleSteps: number;
  /** The day's credited step total once this run is counted. */
  stepsToday: number;
  /** Steps the quest needs — `REWARD_RULES.dailyStepGoal`, carried for display. */
  questGoal: number;
  /** True once the day's total clears the goal, whether or not this run paid. */
  questCompleted: boolean;
  /** True when this is the run that completed the quest, so it is the one that pays. */
  questPaid: boolean;
  /** What the account's shoe tier multiplied the reward by. */
  shoeMultiplier: number;
  /** Stars before the shoe multiplier. */
  baseStars: number;
  /** Stars awarded by this run. */
  stars: number;
  flags: RewardFlag[];
};

export type RunSummary = RunSession & {
  reward: RewardBreakdown;
  /** What the live back end paid for the run's steps: stars per 200 steps, steps saved for the next run. */
  stepReward?: StepRewardResult;
  /** Server-confirmed. Until the backend validates, this stays false. */
  confirmed: boolean;
};

/**
 * The monthly subscription that tops up run credits.
 *
 * Credits it granted do not expire with it: an expired membership stops the
 * monthly top-up, it does not take back runs the account already holds.
 */
export type Membership = {
  status: 'active' | 'expired' | 'none';
  /** ms since epoch. Absent when the account never had one. */
  activeUntil?: number;
  /** Run credits granted by each renewal. */
  runsPerRenewal: number;
  priceUsdt: number;
};

/**
 * What the account may do right now — the run-credit balance and the
 * membership that tops it up. What it has *earned* lives in the profile.
 *
 * Every counter here is the server's: the month buckets are cut with the
 * server clock, which is why `serverTime` travels with them. A phone whose
 * clock says it is next month must not get a fresh purchase allowance.
 */
export type RunEntitlement = {
  /** Run credits left. Bought and granted credits are one pool, and never expire. */
  runsLeft: number;
  /** Runs submitted this server month. */
  runsThisMonth: number;
  /** Extra credits bought this server month — capped, see `credits.ts`. */
  extraRunsBoughtThisMonth: number;
  membership: Membership;
  /** Server clock in ms since epoch, sampled when the entitlement was read. */
  serverTime: number;
};
