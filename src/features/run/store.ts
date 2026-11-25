import { create } from 'zustand';

import { runApi } from '@/services/api';
import { dayKey } from '@/utils/time';
import { checkCanStart, checkPurchase, RUN_CREDIT_RULES, type PayCurrency } from './credits';
import { calculateReward } from './rewards';
import { DEFAULT_SHOE_TIER, type ShoeTier } from './shoes';
import type { RewardBreakdown, RunEntitlement, RunSession, RunSummary } from './types';
import type { RunProfile } from '@/services/api';
import type { StepRewardResult, StepRewardRules } from './stepRewards';

/**
 * What the app assumes before the server has answered: nothing earned, nothing
 * banked today, the free tier. Optimistic defaults would show a quest half
 * finished that the server then denies.
 */
const EMPTY_PROFILE: RunProfile = {
  starsBalance: 0,
  starsEarnedToday: 0,
  stepsToday: 0,
  streakDays: 0,
  shoeTier: DEFAULT_SHOE_TIER,
};

/** Likewise: no credits until the server says otherwise. */
const EMPTY_ENTITLEMENT: RunEntitlement = {
  runsLeft: 0,
  runsThisMonth: 0,
  extraRunsBoughtThisMonth: 0,
  membership: {
    status: 'none',
    runsPerRenewal: RUN_CREDIT_RULES.runsPerRenewal,
    priceUsdt: RUN_CREDIT_RULES.membershipPriceUsdt,
  },
  serverTime: 0,
};

type RunState = {
  history: RunSummary[];
  /** Stars, today's quest progress and the shoe tier. */
  profile: RunProfile;
  /** Run credits and membership, as the server counts them. */
  entitlement: RunEntitlement;
  /**
   * Set when the entitlement could not be read. The quest half of the screen
   * still works; only the credit surfaces go quiet.
   */
  entitlementError?: string;
  loading: boolean;
  exchanging: boolean;
  buying: boolean;
  renewing: boolean;
  error?: string;
  /**
   * The rules of the run under way, where the back end pays stars per 200 steps (the live ALLI APP site):
   * what the run screen counts stars with. Null between runs, and on back ends without step rewards.
   */
  liveRun: StepRewardRules | null;
  /** An earlier run the app never finished, which the server paid when the current one started. */
  recovered: StepRewardResult | null;

  refresh: () => Promise<void>;
  /**
   * Saves the steps counted so far on the server. Resolves true when the run can pay no more stars and
   * should stop. Never throws: a missed checkpoint is caught up by the next one, or by the finish.
   */
  checkpoint: (steps: number) => Promise<boolean>;
  /** Local preview of what a finished run adds to today's quest. */
  previewReward: (session: Pick<RunSession, 'distanceMetres' | 'steps'>) => RewardBreakdown;
  submitRun: (session: RunSession) => Promise<RunSummary>;
  /**
   * Uses one run cycle before recording begins, where the back end books it at the start of a run.
   * A no-op elsewhere. Throws the server's reason (no cycles left, suspended) for the screen to show.
   */
  beginRun: () => Promise<void>;
  /** Burns stars and sends the matching ALLI to the user's wallet. */
  exchangeStars: (stars: number, toAddress: string) => Promise<{ txHash: string; alli: number }>;
  /** Buys extra run credits, paid in ALLI or USDT. */
  buyRuns: (count: number, currency: PayCurrency) => Promise<void>;
  renewMembership: (currency: PayCurrency) => Promise<void>;
  /** Buys a shoe upgrade; the new tier multiplies quests paid from now on. */
  upgradeShoe: (tier: Exclude<ShoeTier, 'leather'>) => Promise<void>;
  upgrading: boolean;
  /** Whether a run may be started — credits, in a form the button can explain. */
  canStart: () => { ok: boolean; reason?: string };
};

export const useRunStore = create<RunState>((set, get) => ({
  history: [],
  profile: EMPTY_PROFILE,
  entitlement: EMPTY_ENTITLEMENT,
  loading: false,
  exchanging: false,
  buying: false,
  renewing: false,
  upgrading: false,
  liveRun: null,
  recovered: null,

  async refresh() {
    set({ loading: true, error: undefined });
    try {
      const [profile, history] = await Promise.all([
        runApi.getProfile(dayKey()),
        runApi.getHistory(),
      ]);
      set({ profile, history, loading: false });
    } catch (error) {
      set({ loading: false, error: (error as Error).message });
    }

    // Read separately, and non-fatally: run credits are not implemented by the
    // backend yet, and a 404 there must not blank the stars the user does have.
    try {
      set({ entitlement: await runApi.getEntitlement(), entitlementError: undefined });
    } catch (error) {
      set({ entitlementError: (error as Error).message });
    }
  },

  previewReward(session) {
    const { profile } = get();
    return calculateReward(session, {
      stepsToday: profile.stepsToday,
      starsEarnedToday: profile.starsEarnedToday,
      shoeTier: profile.shoeTier,
    });
  },

  async beginRun() {
    if (!runApi.startRun) return;
    const key = `run-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    const { runsLeft, rules, previous } = await runApi.startRun(key);
    set((state) => ({
      liveRun: rules ?? null,
      recovered: previous ?? null,
      // With step rewards the cycles are used when the run is paid, not when it starts.
      entitlement: rules
        ? { ...state.entitlement, runsLeft }
        : { ...state.entitlement, runsLeft, runsThisMonth: state.entitlement.runsThisMonth + 1 },
      profile: previous ? { ...state.profile, starsBalance: previous.totalStars } : state.profile,
    }));
  },

  async checkpoint(steps) {
    const run = get().liveRun;
    if (!run || !runApi.checkpointRun) return false;
    try {
      const r = await runApi.checkpointRun(run.serverRunId, steps);
      return r.limitReached || r.finished;
    } catch {
      return false;
    }
  },

  async submitRun(session) {
    set({ error: undefined });
    // The server re-credits the steps from the raw samples; its numbers win.
    const live = get().liveRun;
    const summary = await runApi.submitRun(live ? { ...session, serverRunId: live.serverRunId } : session);
    const paid = summary.stepReward;
    set((state) => ({
      liveRun: null,
      history: [summary, ...state.history.filter((r) => r.id !== summary.id)],
      profile: {
        ...state.profile,
        starsBalance: paid ? paid.totalStars : state.profile.starsBalance + summary.reward.stars,
        starsEarnedToday: state.profile.starsEarnedToday + summary.reward.stars,
        stepsToday: summary.reward.stepsToday,
        // The steps saved towards the next star changed: the step allowance on Today counts them.
        stepRewards: paid && state.profile.stepRewards ? { ...state.profile.stepRewards, stepCarry: paid.carry } : state.profile.stepRewards,
      },
    }));
    // The credit was spent server-side, so the balance is re-read rather than
    // guessed at here.
    try {
      set({ entitlement: await runApi.getEntitlement(), entitlementError: undefined });
    } catch (error) {
      set({ entitlementError: (error as Error).message });
    }
    return summary;
  },

  async exchangeStars(stars, toAddress) {
    set({ exchanging: true, error: undefined });
    try {
      const result = await runApi.exchangeStars(stars, toAddress);
      set((state) => ({
        profile: { ...state.profile, starsBalance: result.starsBalance },
        exchanging: false,
      }));
      return { txHash: result.txHash, alli: result.alli };
    } catch (error) {
      set({ exchanging: false, error: (error as Error).message });
      throw error;
    }
  },

  async buyRuns(count, currency) {
    const check = checkPurchase(count, get().entitlement);
    if (!check.ok) throw new Error(check.reason);

    set({ buying: true, error: undefined });
    try {
      set({ entitlement: await runApi.buyRuns(count, currency), buying: false, entitlementError: undefined });
    } catch (error) {
      set({ buying: false, error: (error as Error).message });
      throw error;
    }
  },

  async renewMembership(currency) {
    set({ renewing: true, error: undefined });
    try {
      set({
        entitlement: await runApi.renewMembership(currency),
        renewing: false,
        entitlementError: undefined,
      });
    } catch (error) {
      set({ renewing: false, error: (error as Error).message });
      throw error;
    }
  },

  async upgradeShoe(tier) {
    set({ upgrading: true, error: undefined });
    try {
      set({ profile: await runApi.upgradeShoe(tier, dayKey()), upgrading: false });
    } catch (error) {
      set({ upgrading: false, error: (error as Error).message });
      throw error;
    }
  },

  canStart() {
    const { entitlement, entitlementError } = get();
    // Unknown is not the same as empty: if the credit balance could not be
    // read, let the run start and let the server be the one to refuse it.
    if (entitlementError) return { ok: true };
    return checkCanStart(entitlement);
  },
}));
