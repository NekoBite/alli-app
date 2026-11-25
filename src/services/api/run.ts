import { isAllirun, isMock } from '@/config/env';
import { allirunRun } from './allirun';
import { RUN_CREDIT_RULES, extraRunsCost, type PayCurrency } from '@/features/run/credits';
import { calculateReward, starsToAlli } from '@/features/run/rewards';
import { DEFAULT_SHOE_TIER, type ShoeTier } from '@/features/run/shoes';
import { creditStepSamples } from '@/features/run/steps';
import type { RunCycleEntry } from '@/features/run/cycleHistory';
import type { StepRewardResult, StepRewardRules } from '@/features/run/stepRewards';
import type { RunEntitlement, RunSession, RunSummary } from '@/features/run/types';
import { dayKey } from '@/utils/time';
import { delay, request } from './client';
import { payIntent } from './payments';
import { mockQuests } from './mockQuests';
import { mockStars } from './mockStars';

/** What the account has earned, as the ledger sees it. */
export type RunProfile = {
  /** Stars held, exchangeable for ALLI. */
  starsBalance: number;
  /** Stars today's quest has paid. Non-zero means today is done. */
  starsEarnedToday: number;
  /** GPS-credited steps banked today, across every run. */
  stepsToday: number;
  /** Consecutive days the quest was completed. */
  streakDays: number;
  /** The NFT footwear tier the account holds — what scales the quest reward. */
  shoeTier: ShoeTier;
  /** Where runs pay stars per steps (the live ALLI APP site): the tier's rule and the steps saved so far. */
  stepRewards?: { stepsPerReward: number; starsPerReward: number; stepCarry: number };
  /** Every tier's step rewards, Leather first, as set in the back office. Absent where the back end does not send them. */
  shoeTiers?: ShoeTierRewards[];
  /** How far the member is towards the next tier (see `features/run/tierProgress.ts`). */
  tierProgress?: TierProgress;
};

/** One shoe tier's step rewards: every `stepsPerReward` steps pays `starsPerReward` stars. */
export type ShoeTierRewards = {
  tier: ShoeTier;
  name: string;
  /** False: runs with this shoe are paused. */
  active: boolean;
  stepsPerReward: number;
  starsPerReward: number;
};

/** A membership gives Silver; a membership and `goldDirectReferrals` direct referrals on Silver or better give Gold. */
export type TierProgress = {
  membershipActive: boolean;
  /** Direct referrals (Gen 1) on Silver or better: with an active membership, or a Silver or Gold shoe. */
  silverDirects: number;
  goldDirectReferrals: number;
};

/** The star → ALLI swap, where the back end has one (the live ALLI APP site). */
export type StarSwapInfo = {
  /** False until the ALLI APP team sets the ALLI price and opens it. */
  enabled: boolean;
  /** ALLI one star buys at today's rate. */
  alliPerStar: number;
  /** USD value of one star. */
  starValue: number;
  minStars: number;
  stars: number;
  /** ALLI from earlier swaps, held in the ALLI APP balance. */
  alliBalance: number;
};

export type StarSwapResult = { stars: number; alli: number; starsLeft: number; alliBalance: number };

export type StarExchangeResult = {
  txHash: string;
  alli: number;
  /** The star balance as it stands after the exchange — no second round trip. */
  starsBalance: number;
};

export interface RunApi {
  /** Stars, today's quest progress and the shoe tier, for the runner's local day. */
  getProfile(day: string): Promise<RunProfile>;
  /**
   * Run credits and membership. Separate from the profile because it is counted
   * on the server's clock, not the runner's local day.
   */
  getEntitlement(): Promise<RunEntitlement>;
  getHistory(): Promise<RunSummary[]>;
  /**
   * Uploads the raw pedometer samples (and the track, if there is one). The server re-credits the
   * steps and returns the authoritative reward — the client's own figure is only a preview.
   * Accepting the run is also what spends a run credit.
   */
  submitRun(session: RunSession): Promise<RunSummary>;
  /**
   * Only where the back end books the run cycle when a run starts rather than when it is submitted
   * (the live ALLI APP site). Absent elsewhere: there the cycle is spent by `submitRun`.
   */
  startRun?(runId: string): Promise<{
    runsLeft: number;
    /** Where the run pays stars per 200 steps: the rules it started with, so the screen can count live. */
    rules?: StepRewardRules;
    /** An earlier run the app never finished, which the server paid when this one started. */
    previous?: StepRewardResult | null;
  }>;
  /**
   * Saves the steps counted so far on the server (about every 30 s), so a run the app never finishes is
   * still paid. Says when the run can pay no more and should stop. Only where `startRun` returns rules.
   */
  checkpointRun?(serverRunId: string, steps: number): Promise<{ limitReached: boolean; finished: boolean }>;
  /** The star → ALLI swap held in the app (live ALLI APP site). Absent where stars are exchanged on-chain. */
  getStarSwap?(): Promise<StarSwapInfo>;
  swapStars?(stars: number, key: string): Promise<StarSwapResult>;
  /**
   * Every change to the run cycles that was not a purchase: free cycles, runs started, and cycles
   * the team added or removed (with their note to the member). Absent where the back end has none.
   */
  getCycleHistory?(): Promise<RunCycleEntry[]>;
  /**
   * Burns stars and sends the matching ALLI on-chain.
   *
   * `toAddress` is explicit rather than looked up server-side: the backend
   * stores a wallet address per account, but paying out to a stale one because
   * the device changed wallets is not a mistake you can take back.
   */
  exchangeStars(stars: number, toAddress: string): Promise<StarExchangeResult>;
  /**
   * Buys extra run credits.
   *
   * The price and the monthly ceiling are enforced server-side; the copies in
   * `RUN_CREDIT_RULES` exist so the screen can show a total before the round
   * trip. How the USDT is actually collected follows the custody decision in
   * README §1 — until that is made, the mock simply grants the credits.
   */
  buyRuns(count: number, currency: PayCurrency): Promise<RunEntitlement>;
  /** Renews the membership for another month and grants its run credits. */
  renewMembership(currency: PayCurrency): Promise<RunEntitlement>;
  /** Buys a shoe upgrade (USDT) and returns the profile with the new tier. */
  upgradeShoe(tier: Exclude<ShoeTier, 'leather'>, day: string): Promise<RunProfile>;
}

const live: RunApi = {
  getProfile: (day) => request(`/v1/run/profile?day=${encodeURIComponent(day)}`),
  getEntitlement: () => request('/v1/run/entitlement'),
  getHistory: () => request('/v1/run/runs'),

  /**
   * Sends the raw track and nothing else that matters.
   *
   * Note what is deliberately NOT in this body: distance, moving time, the
   * rejected-fix count, the credited step count, the day's running total, the
   * shoe multiplier and the stars the screen showed. The server recomputes all
   * of them from `track` and `stepSamples` with the same functions that produced
   * the on-screen preview, so there is nowhere for a modified client to put a
   * better number. The pedometer's raw totals have to be sent — the server
   * cannot read the sensor — and are re-credited, bounded by cadence, from the
   * samples. GPS is not used to judge the steps, so the track is optional.
   */
  submitRun: (session) =>
    request('/v1/run/runs', {
      method: 'POST',
      body: {
        clientRunId: session.id,
        startedAt: session.startedAt,
        endedAt: session.endedAt,
        track: session.track,
        stepSamples: session.stepSamples,
        // The runner's local day, so the quest resets at their midnight.
        day: dayKey(new Date(session.startedAt)),
      },
    }),

  exchangeStars: (stars, toAddress) =>
    request('/v1/run/stars/exchange', {
      method: 'POST',
      body: { stars, toAddress, day: dayKey() },
    }),

  // Purchases are payment intents: quote → pay on chain → the server's watcher grants the credits.
  buyRuns: async (count, currency) => {
    await payIntent({ kind: 'runs', runs: count, currency });
    return request('/v1/run/entitlement');
  },

  renewMembership: async (currency) => {
    await payIntent({ kind: 'membership', currency });
    return request('/v1/run/entitlement');
  },
  upgradeShoe: async (tier, day) => {
    await payIntent({ kind: 'shoe', tier, currency: 'USDT' });
    return request(`/v1/run/profile?day=${encodeURIComponent(day)}`);
  },
};

let mockProfile: RunProfile = {
  starsBalance: mockStars.balance(),
  starsEarnedToday: 0,
  stepsToday: 0,
  streakDays: 4,
  // The tier every account starts on, issued free at registration.
  shoeTier: DEFAULT_SHOE_TIER,
  // As on the live site: 1 star per 200 steps, so the demo's step goal is what its run cycles cover.
  stepRewards: { stepsPerReward: 200, starsPerReward: 1, stepCarry: 0 },
  shoeTiers: [
    { tier: 'leather', name: 'Leather', active: true, stepsPerReward: 6000, starsPerReward: 1 },
    { tier: 'silver', name: 'Silver', active: true, stepsPerReward: 200, starsPerReward: 1 },
    { tier: 'gold', name: 'Gold', active: true, stepsPerReward: 200, starsPerReward: 2 },
  ],
  tierProgress: { membershipActive: false, silverDirects: 3, goldDirectReferrals: 5 },
};

const DAY_MS = 86_400_000;

let mockEntitlement: RunEntitlement = {
  runsLeft: 68,
  runsThisMonth: 0,
  extraRunsBoughtThisMonth: 0,
  membership: {
    status: 'active',
    activeUntil: Date.now() + 14 * DAY_MS,
    runsPerRenewal: RUN_CREDIT_RULES.runsPerRenewal,
    priceUsdt: RUN_CREDIT_RULES.membershipPriceUsdt,
  },
  serverTime: Date.now(),
};

let mockHistory: RunSummary[] = [];

/** The entitlement as the server would report it now, with a fresh clock. */
function readEntitlement(): RunEntitlement {
  const now = Date.now();
  const { membership } = mockEntitlement;
  const expired = membership.activeUntil !== undefined && membership.activeUntil <= now;
  return {
    ...mockEntitlement,
    membership: { ...membership, status: expired ? 'expired' : membership.status },
    serverTime: now,
  };
}

const mock: RunApi = {
  getCycleHistory: () =>
    delay<RunCycleEntry[]>([
      { id: '3', kind: 'admin_adjustment', amount: 5, balanceAfter: 68, note: 'Launch week bonus from the ALLI APP team', createdAt: new Date(Date.now() - 2 * DAY_MS).toISOString() },
      { id: '2', kind: 'run', amount: -1, balanceAfter: 63, note: null, createdAt: new Date(Date.now() - 3 * DAY_MS).toISOString() },
      { id: '1', kind: 'signup', amount: 1, balanceAfter: 1, note: null, createdAt: new Date(Date.now() - 40 * DAY_MS).toISOString() },
    ]),
  getProfile: () => delay({ ...mockProfile, starsBalance: mockStars.balance() }),
  getEntitlement: () => delay(readEntitlement()),
  getHistory: () => delay([...mockHistory]),

  async submitRun(session) {
    // Re-credited from the raw samples, exactly as the server does it — so the
    // mock is not a kinder judge than production.
    const steps = creditStepSamples(session.stepSamples ?? [], session.startedAt).steps;
    const reward = calculateReward(
      { ...session, steps },
      {
        stepsToday: mockProfile.stepsToday,
        starsEarnedToday: mockProfile.starsEarnedToday,
        shoeTier: mockProfile.shoeTier,
      },
    );
    // Samples are not echoed back, the same way the server does not return the
    // raw track: they were inputs to the decision, not part of the receipt.
    const summary: RunSummary = {
      ...session,
      steps,
      stepSamples: undefined,
      reward,
      confirmed: true,
    };
    mockHistory = [summary, ...mockHistory];
    // Credited steps count towards a community step quest.
    if (reward.eligibleSteps > 0) mockQuests.record('steps', reward.eligibleSteps);
    mockProfile = {
      ...mockProfile,
      starsBalance: mockStars.credit(reward.stars),
      starsEarnedToday: mockProfile.starsEarnedToday + reward.stars,
      stepsToday: reward.stepsToday,
    };
    // A recorded run costs a credit whatever it earned, which is what "runs
    // left" means. The server does this inside the same transaction that
    // writes the run, so a retried upload cannot spend two.
    mockEntitlement = {
      ...mockEntitlement,
      runsLeft: Math.max(0, mockEntitlement.runsLeft - 1),
      runsThisMonth: mockEntitlement.runsThisMonth + 1,
    };
    return delay(summary, 700);
  },

  async upgradeShoe(tier) {
    mockProfile = { ...mockProfile, shoeTier: tier };
    return delay({ ...mockProfile, starsBalance: mockStars.balance() }, 900);
  },

  async exchangeStars(stars) {
    const count = Math.floor(stars);
    if (count <= 0) throw new Error('Exchange a whole number of stars.');
    const starsBalance = mockStars.debit(count);
    mockProfile = { ...mockProfile, starsBalance };
    return delay(
      {
        txHash: `0xmock${Date.now().toString(16).padStart(60, '0')}`,
        alli: starsToAlli(count),
        starsBalance,
      },
      900,
    );
  },

  async buyRuns(count, _currency) {
    const runs = Math.floor(count);
    const remaining =
      RUN_CREDIT_RULES.maxExtraRunsPerMonth - mockEntitlement.extraRunsBoughtThisMonth;
    if (runs <= 0) throw new Error('Buy a whole number of runs.');
    if (runs > remaining) throw new Error(`You can buy ${remaining} more runs this month.`);

    // TODO: this is where the USDT charge happens server-side. Nothing is
    // debited here — see README §1 before wiring a real payment.
    void extraRunsCost(runs);
    mockEntitlement = {
      ...mockEntitlement,
      runsLeft: mockEntitlement.runsLeft + runs,
      extraRunsBoughtThisMonth: mockEntitlement.extraRunsBoughtThisMonth + runs,
    };
    return delay(readEntitlement(), 700);
  },

  async renewMembership(_currency) {
    const now = Date.now();
    const current = mockEntitlement.membership.activeUntil ?? now;
    // Renewing early extends rather than restarts — the reference app opens
    // renewal on the expiry date, but losing paid-for days to an early tap is
    // the kind of thing users file tickets about.
    const from = Math.max(now, current);
    mockEntitlement = {
      ...mockEntitlement,
      runsLeft: mockEntitlement.runsLeft + RUN_CREDIT_RULES.runsPerRenewal,
      membership: {
        ...mockEntitlement.membership,
        status: 'active',
        activeUntil: from + 30 * DAY_MS,
      },
    };
    return delay(readEntitlement(), 900);
  },
};

export const runApi: RunApi = isMock ? mock : isAllirun ? allirunRun : live;
