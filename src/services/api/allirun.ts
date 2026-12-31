/**
 * The live ALLI APP back end (NekoBite/ALLIAPP-Current, allirun.allicoin.io) behind the app's own
 * API interfaces (`EXPO_PUBLIC_DATA_SOURCE=allirun`): the web build that site serves, and the phone app.
 *
 * The web build is same origin, so every call carries that site's httpOnly session cookie and there
 * is no token for it to hold. The phone app gets a token in the sign-in answer instead and sends it
 * as a bearer header (`client.ts`). Only what the live back end actually does is wired here: sign-in,
 * the account and its USDT balance, memberships and extra run cycles, withdrawals, runs that pay
 * stars per 200 steps (one run cycle per star reward, leftover steps saved for the next run), the
 * star → ALLI swap held in the ALLI APP balance, the ALLI RUN team, and the Garden (`orchard.ts`, which
 * switches itself off until staff open it). Everything it does not do yet (the Market, the on-chain ALLI wallet, buying NFT shoes, the card) stays behind a
 * "Coming soon" cover in the screens and is refused here rather than faked.
 */
import type { ServerSeason } from '@/features/landing/season';
import { calculateReward } from '@/features/run/rewards';
import { DEFAULT_SHOE_TIER, type ShoeTier } from '@/features/run/shoes';
import { streakDays } from '@/features/run/streak';
import type { StepRewardResult } from '@/features/run/stepRewards';
import { creditStepSamples } from '@/features/run/steps';
import type { RunEntitlement, RunSummary } from '@/features/run/types';
import type { CommissionLevel, ReferralRates } from '@/features/referrals/rules';
import { defaultRates, REFERRAL_RULES } from '@/features/referrals/rules';
import { standInStatus } from '@/features/referrals/standIn';
import type { Downline, ProgramDetail, ProgramSummary, ReferralHub, ReferralProgramId } from '@/features/referrals/types';
import { KEYS, kv } from '@/services/storage/kv';
import { dayKey } from '@/utils/time';
import type { Account, AccountApi, AlliEntry, AlliOwnWallet, MembershipPerks, RunDownline, UsdtTransaction, Withdrawal } from './account';
import type { AuthApi, AuthSession, AuthUser } from './auth';
import { ApiError, request } from './client';
import type { ReferralApi } from './referrals';
import type { RunApi, RunProfile } from './run';
import type { MemberTransfer, SentTransfer, TransferCurrency, TransferRecipientLookup } from './transfers';
import type { WalletApi } from './wallet';

/** What the live site says it cannot do yet. One sentence, used everywhere it is refused. */
export const COMING_SOON = 'Coming soon. This part of ALLI is not live yet.';

/** GET /api/me, as the live back end sends it. */
type LiveMe = {
  email: string | null;
  username: string | null;
  joinedAt: string;
  role: string;
  hasPassword: boolean;
  needsPassword: boolean;
  walletAddress: string | null;
  onboarded: boolean;
  /** Ask once whether they had an old AURA RUN account (absent on a back end from before old accounts). */
  legacyPrompt?: boolean;
  /** False when staff turned the old-account step off at sign-up (absent on an older back end: shown). */
  legacyAtSignup?: boolean;
  sponsor: string | null;
  balance: string;
  depositAddress: string | null;
  membership: { active: boolean; expiresAt: string | null };
  runCycles: number;
  stars: number | string;
  webTestRun: boolean;
  runCyclesPerMembership: number;
  commissionNeedsMembership: boolean;
  /** False when the admin hid the Garden referral program (absent on an older back end). */
  gardenReferralVisible?: boolean;
  starValue: string | number;
  referralLink: string | null;
  membershipPrice: string;
  membershipDays: number;
  extraRuns: { price: string; onSale: boolean; maxPerMonth: number; boughtThisMonth: number };
  withdrawals: { enabled: boolean; min: string; fee: string; dailyLimit: string };
  /**
   * Member-to-member transfers: the switch the back office sets (off by default), and per-currency
   * limits. Absent on a back end from before them.
   */
  transfers?: { enabled: boolean; usdt: { min: string; dailyLimit: string }; alli: { min: string; dailyLimit: string } };
  /** ALLI withdrawals (absent on a back end from before them). */
  alliWithdrawals?: { enabled: boolean; min: string; fee: string; dailyLimit: string; allowed: boolean; ownLimit?: string | null };
  /** ALLI held in the ALLI APP balance: from swapping stars, and ALLI deposited to the deposit address. */
  alliBalance?: string;
  /** All-time totals of where that ALLI came from (absent on a back end from before ALLI deposits). */
  alliSources?: { stars: string; deposits: string };
  /** The ALLI token contract members deposit (absent before ALLI deposits; null on a network without one). */
  alliToken?: string | null;
  /** Step rewards for the member's shoe tier. Absent on a back end from before step rewards. */
  rewards?: {
    tier: string;
    tierName: string;
    active: boolean;
    stepsPerReward: number;
    starsPerReward: number;
    dailyStarLimit: number;
    runsPerRenewal: number;
    stepCarry: number;
  };
  /** Every tier's step rewards, and the progress towards the next tier (absent on a back end from before them). */
  shoeTiers?: { tier: string; name: string; active: boolean; stepsPerReward: number; starsPerReward: number }[];
  tierProgress?: { membershipActive: boolean; silverDirects: number; goldDirectReferrals: number };
  starsToday?: number;
  activeRun?: { runId: number; steps: number; stepsCredited: number; startedAt: string } | null;
  swap?: { enabled: boolean; starValue: string; alliPriceUsdt: string; alliPerStar: string; minStars: number };
};

/** POST /api/me/runs and /checkpoint: the run's live state. */
type LiveRunState = {
  runId: number;
  stepsPerReward: number;
  starsPerReward: number;
  carryStart: number;
  runCycles: number;
  dailyStarsLeft: number | null;
  limitReached: boolean;
  finished?: boolean;
};

/** POST /api/me/runs/:id/finish: what the run paid. */
type LiveRunResult = {
  runId: number;
  steps: number;
  stepsCredited: number;
  carryStart: number;
  rewards: number;
  stars: number;
  carry: number;
  stepsPerReward: number;
  runCycles: number;
  totalStars: number;
  endReason: string;
};

const toResult = (r: LiveRunResult): StepRewardResult => ({
  stepsCredited: r.stepsCredited,
  carryStart: r.carryStart,
  rewards: r.rewards,
  stars: r.stars,
  carry: r.carry,
  stepsPerReward: r.stepsPerReward,
  runCycles: r.runCycles,
  totalStars: r.totalStars,
  endReason: r.endReason,
});

const getMe = (token?: string) => request<LiveMe>('/api/me', token ? { token } : {});

/** A fresh Idempotency-Key, for calls the app's interface does not hand one to. */
function newKey(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c?.randomUUID) return c.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

// ---------------------------------------------------------------- auth

function toUser(me: LiveMe): AuthUser {
  return {
    // The live API never hands out internal ids; the email is unique and stable for this account.
    id: me.email ?? me.username ?? 'me',
    email: me.email,
    displayName: me.username,
    walletAddress: me.walletAddress,
    createdAt: me.joinedAt,
    username: me.username,
    hasPassword: me.hasPassword,
    isStaff: me.role !== 'member',
  };
}

/** On the web the cookie is the session; this marker only tells the auth store that one exists. */
const COOKIE_SESSION = 'cookie';

/** The session just started: the phone app's token from the answer, or the web build's cookie. */
async function liveSession(token: string | undefined, extra: Partial<AuthSession> = {}): Promise<AuthSession> {
  const me = await getMe(token);
  return {
    token: token ?? COOKIE_SESSION,
    expiresAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    user: toUser(me),
    // No wallet is made at sign-up on the live site, so there is no "Your wallet is ready" screen.
    isNew: false,
    needsUsername: !me.username,
    needsLegacy: me.legacyPrompt === true,
    legacyAtSignup: me.legacyAtSignup !== false,
    ...extra,
  };
}

export const allirunAuth: AuthApi & { loadMe: () => Promise<LiveMe> } = {
  loadMe: getMe,

  async requestCode(email) {
    await request('/api/auth/request-code', { method: 'POST', body: { email }, anonymous: true });
  },

  async verifyCode(email, code, ref) {
    const r = await request<{ created: boolean; needsUsername: boolean; needsPassword: boolean; token?: string }>('/api/auth/verify', {
      method: 'POST',
      body: { email, code, ...(ref ? { ref } : {}) },
      anonymous: true,
    });
    return liveSession(r.token, { needsPassword: r.needsPassword, needsUsername: r.needsUsername });
  },

  async signInWithProvider() {
    // Google on the live site goes through the server: a full-page redirect on the web
    // (`googleSignInUrl`), the phone's browser in the app (`features/auth/liveGoogle.ts`).
    throw new Error('Use the Continue with Google button.');
  },

  async loginWithPassword(email, password) {
    // One email field decides the road, as on the live site: no password yet means a code is emailed.
    const start = await request<{ method: 'password' | 'code' }>('/api/auth/start', {
      method: 'POST',
      body: { email },
      anonymous: true,
    });
    if (start.method === 'code') return { needsPassword: true };
    const r = await request<{ token?: string }>('/api/auth/login', { method: 'POST', body: { email, password }, anonymous: true });
    return liveSession(r.token, { needsPassword: false });
  },

  me: async () => toUser(await getMe()),

  async logout() {
    await request('/api/auth/logout', { method: 'POST' });
  },
};

/**
 * Where "Continue with Google" goes: the live server runs the whole OAuth round trip. The phone app
 * adds its PKCE challenge, and the server sends it back to alli://auth with a one-time code.
 */
export function googleSignInUrl(ref?: string, appChallenge?: string): string {
  const valid = ref && /^[A-Za-z0-9_]{3,20}$/.test(ref) ? ref : '';
  // Built by hand: React Native's URLSearchParams has not always had set().
  const parts = [
    ...(valid ? [`ref=${encodeURIComponent(valid)}`] : []),
    ...(appChallenge ? ['app=1', `cc=${encodeURIComponent(appChallenge)}`] : []),
  ];
  return `/api/auth/google${parts.length ? `?${parts.join('&')}` : ''}`;
}

/**
 * The phone app's half of Google sign-in: the one-time code from alli://auth?c=…, plus the PKCE
 * verifier only this app holds, swapped for a session.
 */
export async function exchangeGoogleCode(code: string, verifier: string): Promise<AuthSession> {
  const r = await request<{ token: string; needsUsername: boolean }>('/api/auth/app/exchange', {
    method: 'POST',
    body: { code, verifier },
    anonymous: true,
  });
  return liveSession(r.token, { needsUsername: r.needsUsername });
}

/** The ?e=<key> the live server adds when Google sign-in did not complete. */
export const GOOGLE_ERRORS: Record<string, string> = {
  google_off: 'Google sign-in is not set up yet.',
  google_cancelled: 'Google sign-in was cancelled.',
  google_failed: 'Google sign-in did not work. Please try again, or use your email.',
  staff: 'Staff accounts cannot use Google. Enter your email to sign in.',
  suspended: 'This account is suspended. Contact support.',
  invite: 'Sign-up is by invitation only. Open the invite link you were given and try again.',
  linked: 'This email is already linked to a different Google account.',
};

/** Public numbers the sign-up page shows (prices, commission levels, whether Google is on). */
export type PublicInfo = {
  membershipPrice: string;
  membershipDays: number;
  runCyclesPerMembership: number;
  /** Free run cycles every new account gets (the back office sets it; 0 = none). */
  signupRunCycles?: number;
  commissionLevels: CommissionLevel[];
  googleEnabled: boolean;
  referralRequired: boolean;
  maintenance: boolean;
  maintenanceMessage: string | null;
  /** The back office's seasonal theme, its dates and its texts (older servers do not send them). */
  season?: ServerSeason;
};

let infoCache: Promise<PublicInfo> | null = null;
export function publicInfo(): Promise<PublicInfo> {
  infoCache ??= request<PublicInfo>('/api/public/info', { anonymous: true }).catch((error) => {
    infoCache = null;
    throw error;
  });
  return infoCache;
}

// ---------------------------------------------------------------- account

const TIER_ORDER = ['leather', 'silver', 'gold'];

/**
 * What a membership changes for this member. The tier follows the back end's `src/services/shoes.js`: a membership
 * gives Silver, or Gold with enough Silver direct referrals, and never less than the shoe they have now.
 */
function toPerks(me: LiveMe): MembershipPerks {
  const p = me.tierProgress;
  const earned = p && p.silverDirects >= p.goldDirectReferrals ? 'gold' : 'silver';
  const next = me.shoeTiers?.find((t) => t.tier === earned && t.active);
  const now = me.rewards;
  const up = !!next && !!now && TIER_ORDER.indexOf(earned) > TIER_ORDER.indexOf(now.tier);
  return {
    commission: me.commissionNeedsMembership,
    withdrawals: !me.membership.active && me.alliWithdrawals?.ownLimit != null,
    shoe: up
      ? {
          name: next.name,
          starsPerReward: next.starsPerReward,
          stepsPerReward: next.stepsPerReward,
          better: next.starsPerReward / next.stepsPerReward > now.starsPerReward / now.stepsPerReward,
        }
      : null,
  };
}

function toAccount(me: LiveMe): Account {
  return {
    email: me.email,
    username: me.username,
    joinedAt: me.joinedAt,
    hasPassword: me.hasPassword,
    needsPassword: me.needsPassword,
    sponsor: me.sponsor,
    balance: String(me.balance),
    depositAddress: me.depositAddress,
    membership: me.membership,
    runCredits: me.runCycles,
    referralLink: me.referralLink,
    membershipPrice: String(me.membershipPrice),
    membershipDays: me.membershipDays,
    runCyclesPerMembership: me.runCyclesPerMembership,
    membershipPerks: toPerks(me),
    extraRuns: me.extraRuns,
    withdrawals: me.withdrawals,
    transfers: me.transfers
      ? {
          enabled: me.transfers.enabled === true,
          usdt: { min: String(me.transfers.usdt.min), dailyLimit: String(me.transfers.usdt.dailyLimit) },
          alli: { min: String(me.transfers.alli.min), dailyLimit: String(me.transfers.alli.dailyLimit) },
        }
      : undefined,
  };
}

type LiveWithdrawal = Omit<Withdrawal, 'id'> & { id: number | string };
const toWithdrawal = (w: LiveWithdrawal): Withdrawal => ({ ...w, id: String(w.id), amount: String(w.amount), fee: String(w.fee), netAmount: String(w.netAmount) });

/**
 * One member of the team, as GET /api/me/downline sends it. `key` only means something inside one
 * answer; `parent` is the key of the member they joined under, or null when they joined under you.
 * (Servers before the genealogy tree sent neither: everyone is then drawn under you.)
 */
type LiveDownlineMember = {
  key?: string;
  parent?: string | null;
  username: string | null;
  generation: number;
  joinedAt: string;
  active: boolean;
};

/** Someone from the member's old AURA RUN team who is not in their team yet (see RunDownline.oldTeam). */
type LiveOldTeamMember = NonNullable<RunDownline['oldTeam']>[number];

type LiveTransaction = {
  id: number | string;
  amount: string;
  kind: UsdtTransaction['kind'];
  created_at: string;
  generation: number | null;
  from_username: string | null;
  tx_hash: string | null;
};

/** A row of `GET /api/me/transfers`, and the answer to `POST /api/me/transfers`. */
type LiveTransfer = {
  id: number | string;
  currency: TransferCurrency;
  amount: string | number;
  note?: string | null;
  direction: 'in' | 'out';
  counterpart: string;
  /** The recipient's username, on an outgoing transfer. */
  toUsername?: string | null;
  createdAt: string;
  duplicate?: boolean;
};

const toMemberTransfer = (t: LiveTransfer): MemberTransfer => ({
  id: String(t.id),
  currency: t.currency,
  amount: String(t.amount),
  note: t.note ?? null,
  direction: t.direction,
  counterpart: t.counterpart,
  createdAt: t.createdAt,
});

const toSentTransfer = (t: LiveTransfer): SentTransfer => ({
  ...toMemberTransfer(t),
  direction: 'out',
  toUsername: t.toUsername ?? '',
  duplicate: !!t.duplicate,
});

export const allirunAccount: AccountApi = {
  get: async () => toAccount(await getMe()),
  setUsername: (username) => request('/api/me/username', { method: 'PUT', body: { username } }),
  async setPassword(password) {
    await request('/api/me/password', { method: 'PUT', body: { password } });
  },
  buyMembership: (idempotencyKey) => request('/api/me/membership', { method: 'POST', idempotencyKey }),
  buyExtraRuns: (quantity, idempotencyKey) =>
    request('/api/me/extra-runs', { method: 'POST', body: { quantity }, idempotencyKey }),
  withdrawals: async () => (await request<LiveWithdrawal[]>('/api/me/withdrawals')).map(toWithdrawal),
  requestWithdrawal: async (toAddress, amount, idempotencyKey) =>
    toWithdrawal(await request<LiveWithdrawal>('/api/me/withdrawals', { method: 'POST', body: { toAddress, amount }, idempotencyKey })),
  async cancelWithdrawal(id) {
    await request(`/api/me/withdrawals/${encodeURIComponent(id)}/cancel`, { method: 'POST' });
  },
  async alliWithdrawalInfo() {
    const me = await getMe();
    const w = me.alliWithdrawals;
    return {
      balance: String(me.alliBalance ?? '0'),
      // A back end from before ALLI deposits sends no sources: all of it came from stars.
      fromStars: me.alliSources?.stars ?? String(me.alliBalance ?? '0'),
      deposited: me.alliSources?.deposits ?? '0',
      // ALLI deposits need a back end that watches for them; an older one would never credit them.
      depositAddress: me.alliSources && me.alliToken ? me.depositAddress : null,
      alliToken: me.alliToken ?? null,
      enabled: !!w?.enabled,
      min: w?.min ?? '0',
      fee: w?.fee ?? '0',
      dailyLimit: w?.dailyLimit ?? '0',
      allowed: w?.allowed ?? false,
      ownLimit: w?.ownLimit ?? null,
      walletAddress: me.walletAddress,
    };
  },
  alliWithdrawals: async () => (await request<LiveWithdrawal[]>('/api/me/withdrawals?currency=ALLI')).map(toWithdrawal),
  alliHistory: async () =>
    (
      await request<
        { id: number; kind: AlliEntry['kind']; amount: string; balanceAfter: string; stars: number | null; txHash?: string | null; createdAt: string }[]
      >('/api/me/alli')
    ).map((e) => ({ ...e, id: String(e.id), txHash: e.txHash ?? null })),
  alliOwnWallet: () => request<AlliOwnWallet>('/api/me/alli-wallet'),
  requestAlliWithdrawal: async (toAddress, amount, idempotencyKey) =>
    toWithdrawal(
      await request<LiveWithdrawal>('/api/me/withdrawals', { method: 'POST', body: { toAddress, amount, currency: 'ALLI' }, idempotencyKey }),
    ),
  async sendTransfer(input, idempotencyKey) {
    return toSentTransfer(
      await request<LiveTransfer>('/api/me/transfers', {
        method: 'POST',
        body: { to: input.to, currency: input.currency, amount: input.amount, ...(input.note ? { note: input.note } : {}) },
        idempotencyKey,
      }),
    );
  },
  // Is this address another member's deposit address? The withdraw screen asks before refusing it.
  lookupTransferRecipient: (address) =>
    request<TransferRecipientLookup>(`/api/me/transfers/lookup?address=${encodeURIComponent(address)}`),
  async transfers(currency) {
    const rows = await request<LiveTransfer[]>(`/api/me/transfers${currency ? `?currency=${currency}` : ''}`);
    // The endpoint answers newest first; keep that order for the screen.
    return rows.map(toMemberTransfer);
  },
  transactions: async () =>
    (await request<LiveTransaction[]>('/api/me/transactions')).map((t) => ({
      id: String(t.id),
      amount: String(t.amount),
      kind: t.kind,
      createdAt: t.created_at,
      generation: t.generation,
      fromUsername: t.from_username,
      txHash: t.tx_hash,
    })),
  async downline() {
    const [me, d] = await Promise.all([
      getMe(),
      request<{ generations: number; members: LiveDownlineMember[]; oldTeam?: LiveOldTeamMember[] }>('/api/me/downline'),
    ]);
    return { ...d, earning: me.membership.active || !me.commissionNeedsMembership };
  },
};

// ---------------------------------------------------------------- runs


/**
 * Runs recorded in this browser. The live back end only books the run cycle a run uses: what a run
 * measured (steps, distance, route) has nowhere to go on the server yet, so it is kept on the device
 * for the history and report screens.
 */
/** Per account: two members signing in on one phone never see each other's runs. */
const historyKey = (me: LiveMe) => `${KEYS.runHistory}:${(me.email ?? me.username ?? 'me').toLowerCase()}`;

async function localRuns(me?: LiveMe): Promise<RunSummary[]> {
  const owner = me ?? (await getMe());
  return (await kv.get<RunSummary[]>(historyKey(owner)).catch(() => null)) ?? [];
}

function stepsOn(day: string, runs: RunSummary[]): number {
  return runs.filter((r) => dayKey(new Date(r.startedAt)) === day).reduce((sum, r) => sum + (r.steps ?? 0), 0);
}

type LiveRunCycleEntry = { id?: number | string; kind: string; amount: number; balanceAfter?: number; note?: string | null; createdAt: string; test?: boolean };

async function entitlement(me?: LiveMe): Promise<RunEntitlement> {
  const [m, entries] = await Promise.all([
    me ? Promise.resolve(me) : getMe(),
    request<LiveRunCycleEntry[]>('/api/me/run-cycles').catch(() => [] as LiveRunCycleEntry[]),
  ]);
  const now = new Date();
  const monthStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
  const until = m.membership.expiresAt ? Date.parse(m.membership.expiresAt) : undefined;
  return {
    runsLeft: m.runCycles,
    // Run cycles used this month: one per reward (and, before step rewards, one per run started).
    runsThisMonth: entries
      .filter((e) => (e.kind === 'run' || e.kind === 'reward') && Date.parse(e.createdAt) >= monthStart)
      .reduce((n, e) => n + Math.abs(Number(e.amount)), 0),
    extraRunsBoughtThisMonth: m.extraRuns.boughtThisMonth,
    membership: {
      status: m.membership.active ? 'active' : until ? 'expired' : 'none',
      activeUntil: until,
      runsPerRenewal: m.runCyclesPerMembership,
      priceUsdt: Number(m.membershipPrice),
    },
    serverTime: Date.now(),
  };
}

const SHOE_TIERS: readonly ShoeTier[] = ['leather', 'silver', 'gold'];
const tierOf = (me: LiveMe): ShoeTier =>
  SHOE_TIERS.includes(me.rewards?.tier as ShoeTier) ? (me.rewards!.tier as ShoeTier) : DEFAULT_SHOE_TIER;

export const allirunRun: RunApi = {
  async getProfile(day): Promise<RunProfile> {
    const me = await getMe();
    const runs = await localRuns(me);
    return {
      starsBalance: Number(me.stars) || 0,
      starsEarnedToday: me.starsToday ?? 0,
      stepsToday: stepsOn(day, runs),
      streakDays: streakDays(runs),
      shoeTier: tierOf(me),
      stepRewards: me.rewards
        ? { stepsPerReward: me.rewards.stepsPerReward, starsPerReward: me.rewards.starsPerReward, stepCarry: me.rewards.stepCarry }
        : undefined,
      shoeTiers: me.shoeTiers
        ?.filter((t) => SHOE_TIERS.includes(t.tier as ShoeTier))
        .map((t) => ({ ...t, tier: t.tier as ShoeTier })),
      tierProgress: me.tierProgress,
    };
  },

  getEntitlement: () => entitlement(),

  async getCycleHistory() {
    const rows = await request<LiveRunCycleEntry[]>('/api/me/run-cycles');
    return rows.map((r, i) => ({
      id: String(r.id ?? i),
      kind: r.kind,
      amount: Number(r.amount),
      balanceAfter: Number(r.balanceAfter ?? 0),
      note: r.note ?? null,
      createdAt: r.createdAt,
      test: !!r.test,
    }));
  },

  getHistory: () => localRuns(),

  async startRun(runId) {
    // Needs a run cycle but uses none: the server uses one per 200 steps when the run stops. The run id
    // is the idempotency key, so a retried request opens no second run.
    const r = await request<LiveRunState & { previous?: LiveRunResult | null }>('/api/me/runs', {
      method: 'POST',
      body: { source: 'app' },
      idempotencyKey: runId.slice(0, 64),
    });
    return {
      runsLeft: r.runCycles,
      rules: r.stepsPerReward
        ? {
            serverRunId: String(r.runId),
            stepsPerReward: r.stepsPerReward,
            starsPerReward: r.starsPerReward,
            carryStart: r.carryStart,
            runCycles: r.runCycles,
            dailyStarsLeft: r.dailyStarsLeft ?? null,
          }
        : undefined,
      previous: r.previous ? toResult(r.previous) : null,
    };
  },

  async checkpointRun(serverRunId, steps) {
    const r = await request<LiveRunState>(`/api/me/runs/${encodeURIComponent(serverRunId)}/checkpoint`, {
      method: 'POST',
      body: { steps: Math.max(0, Math.floor(steps)) },
    });
    return { limitReached: !!r.limitReached, finished: !!r.finished };
  },

  async submitRun(session) {
    const me = await getMe();
    const runs = await localRuns(me);
    const steps = creditStepSamples(session.stepSamples ?? [], session.startedAt).steps;
    // The server pays the run: one reward per 200 steps, the leftover saved for the next run.
    const paid = session.serverRunId
      ? toResult(
          await request<LiveRunResult>(`/api/me/runs/${encodeURIComponent(session.serverRunId)}/finish`, {
            method: 'POST',
            body: { steps: Math.max(steps, Math.floor(session.steps ?? 0)) },
          }),
        )
      : undefined;
    const before = stepsOn(dayKey(new Date(session.startedAt)), runs.filter((r) => r.id !== session.id));
    const reward = calculateReward({ ...session, steps }, { stepsToday: before, starsEarnedToday: 0, shoeTier: tierOf(me) });
    const stars = paid?.stars ?? 0;
    const summary: RunSummary = {
      ...session,
      steps,
      stepSamples: undefined,
      // The quest ring is progress only; the stars are what the server paid for the steps.
      reward: { ...reward, baseStars: stars, stars, shoeMultiplier: 1, questPaid: stars > 0 },
      stepReward: paid,
      confirmed: !!paid,
    };
    await kv.set(historyKey(me), [summary, ...runs.filter((r) => r.id !== session.id)].slice(0, 200)).catch(() => undefined);
    return summary;
  },

  async getStarSwap() {
    const me = await getMe();
    return {
      enabled: !!me.swap?.enabled,
      alliPerStar: Number(me.swap?.alliPerStar ?? 0),
      starValue: Number(me.swap?.starValue ?? me.starValue ?? 0),
      minStars: me.swap?.minStars ?? 1,
      stars: Number(me.stars) || 0,
      alliBalance: Number(me.alliBalance ?? 0),
    };
  },

  async swapStars(stars, key) {
    const r = await request<{ stars: number; alli: string; starsLeft: number; alliBalance: string }>('/api/me/stars/swap', {
      method: 'POST',
      body: { stars },
      idempotencyKey: key.slice(0, 64),
    });
    return { stars: r.stars, alli: Number(r.alli), starsLeft: r.starsLeft, alliBalance: Number(r.alliBalance) };
  },

  async exchangeStars() {
    // On-chain payouts are not live: stars are swapped for ALLI held in the ALLI APP balance (`swapStars`).
    throw new Error(COMING_SOON);
  },

  async buyRuns(count) {
    // Paid from the USDT balance on the live site; there is no ALLI payment yet.
    await allirunAccount.buyExtraRuns(Math.floor(count), newKey());
    return entitlement();
  },

  async renewMembership() {
    await allirunAccount.buyMembership(newKey());
    return entitlement();
  },

  async upgradeShoe() {
    throw new Error(COMING_SOON);
  },
};

// ---------------------------------------------------------------- referrals

const percentBps = (levels: readonly CommissionLevel[]) =>
  levels.map((l) => (l.type === 'percent' ? Math.round(Number(l.value) * 100) : 0));

async function runEarnings(): Promise<number> {
  const txs = await allirunAccount.transactions();
  return txs.filter((t) => t.kind === 'commission').reduce((sum, t) => sum + Number(t.amount), 0);
}

function soonProgram(program: ReferralProgramId): ProgramSummary {
  return { program, code: '', link: '', status: 'comingSoon', earned: { usdt: 0, alli: 0 }, teamSize: 0 };
}

async function runProgram(): Promise<ProgramDetail> {
  const [me, team, earned] = await Promise.all([getMe(), allirunAccount.downline(), runEarnings()]);
  const byGen: number[] = [];
  for (const m of team.members) byGen[m.generation - 1] = (byGen[m.generation - 1] ?? 0) + 1;
  const until = me.membership.expiresAt ? new Date(me.membership.expiresAt) : null;
  return {
    program: 'run',
    code: me.username ?? '',
    link: me.referralLink ?? '',
    status: team.earning ? 'earning' : 'locked',
    earned: { usdt: earned, alli: 0 },
    teamSize: team.members.length,
    teamByGeneration: Array.from({ length: Math.max(team.generations, byGen.length) }, (_, i) => byGen[i] ?? 0),
    qualification: [
      ...(me.commissionNeedsMembership
        ? [{
            label: 'Membership active',
            met: me.membership.active,
            detail: until && me.membership.active ? `until ${until.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : undefined,
          }]
        : []),
      { label: 'Username chosen (it is your invite link)', met: !!me.username },
    ],
    rolledUp: { usdt: 0, alli: 0 },
  };
}

export const allirunReferrals: ReferralApi = {
  async getHub(): Promise<ReferralHub> {
    const [run, me] = await Promise.all([runProgram(), getMe()]);
    const { program, code, link, status, earned, teamSize } = run;
    const showGarden = me.gardenReferralVisible !== false;
    return {
      totalEarnedUsdt: earned.usdt,
      // Commission lands in the USDT balance the moment it is earned.
      paidOutUsdt: earned.usdt,
      rolledUpUsdt: 0,
      programs: [{ program, code, link, status, earned, teamSize }, ...(showGarden ? [soonProgram('garden')] : []), soonProgram('market'), soonProgram('card')],
    };
  },

  async getProgram(program) {
    if (program === 'run') return runProgram();
    return { ...soonProgram(program), teamByGeneration: [], qualification: [], rolledUp: { usdt: 0, alli: 0 } };
  },

  async getDownline(program): Promise<Downline> {
    if (program !== 'run') return { program, total: 0, members: [] };
    const team = await allirunAccount.downline();
    return {
      program,
      // The team proper: stand-ins from the old AURA RUN team are drawn too, but not counted.
      total: team.members.length,
      members: [
        ...team.members.map((m, i) => ({
          id: m.key ?? `m${i + 1}`,
          handle: m.username ?? 'New member',
          generation: m.generation,
          sponsorId: m.parent ?? null,
          tier: DEFAULT_SHOE_TIER,
          qualified: m.active,
          note: `joined ${new Date(m.joinedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`,
        })),
        ...(team.oldTeam ?? []).map((m) => ({
          id: m.key,
          handle: m.label,
          generation: m.generation,
          sponsorId: m.parent,
          tier: DEFAULT_SHOE_TIER,
          qualified: false,
          note: standInStatus(m.status, m.active),
          standIn: m.status,
        })),
      ],
    };
  },

  async attribute() {
    // On the live site the sponsor is fixed at sign-up: the invite travels with the code sign-in
    // (`verifyCode`'s `ref`) or Google's `?ref=`. Nothing to do afterwards.
    return { program: 'run' };
  },

  async getRates(): Promise<ReferralRates> {
    const info = await publicInfo();
    return { ...defaultRates(), run: percentBps(info.commissionLevels), runLevels: info.commissionLevels };
  },
};

/** True when the error means "not signed in". */
export const isSignedOutError = (error: unknown) => error instanceof ApiError && error.status === 401;

/** Program titles the referral hub shows as Coming soon on the live site. */
export const SOON_PROGRAMS = (Object.keys(REFERRAL_RULES) as ReferralProgramId[]).filter((p) => p !== 'run');

// ---------------------------------------------------------------- wallet

/**
 * The live site has no self-custody wallet. Members used to get one at sign-up (keys made in their browser and
 * shown once); members sent tokens to it that nothing credited and that no one could move without the recovery
 * phrase. Its address is never shown again: deposits go to the member's deposit address.
 */
export const allirunWallet: WalletApi = {
  async getAccount() {
    throw new Error(COMING_SOON);
  },
  getTransactions: async () => [],
  getPrices: async () => ({ ALLI: 0, USDT: 1, BNB: 0, asOf: Date.now() }),
};
