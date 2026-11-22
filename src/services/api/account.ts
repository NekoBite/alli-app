import { isAllirun, isMock } from '@/config/env';
import type { StandInStatus } from '@/features/referrals/types';
import { allirunAccount } from './allirun';
import { delay, request } from './client';

/**
 * The member's own account on the server: profile, the custodial USDT balance, buying membership and
 * extra runs from it, withdrawals, and their ALLI RUN team (server/src/account/routes.ts).
 *
 * Every amount is a USDT decimal string, as the server sends it: money never passes through a float
 * on its way to the screen.
 */
export type Account = {
  email: string | null;
  username: string | null;
  joinedAt: string;
  hasPassword: boolean;
  needsPassword: boolean;
  /** Username of the ALLI RUN sponsor, fixed when the account joined. */
  sponsor: string | null;
  balance: string;
  /** BEP-20 USDT sent here is credited after the deposit watcher sees it confirmed. Null until configured. */
  depositAddress: string | null;
  membership: { active: boolean; expiresAt: string | null };
  runCredits: number;
  /** alliapp.io/r/<username>, once a username is chosen. */
  referralLink: string | null;
  membershipPrice: string;
  membershipDays: number;
  runCyclesPerMembership: number;
  extraRuns: { price: string; onSale: boolean; maxPerMonth: number; boughtThisMonth: number };
  withdrawals: { enabled: boolean; min: string; fee: string; dailyLimit: string };
};

export type PaidCommission = { generation: number; username: string | null; amount: string };

export type PurchaseResult = {
  purchaseId: string;
  price?: string;
  membershipExpiresAt?: string;
  runCyclesAdded?: number;
  commissions?: PaidCommission[];
  duplicate?: boolean;
};

export type WithdrawalStatus = 'pending_review' | 'approved' | 'sending' | 'sent' | 'failed' | 'rejected' | 'cancelled';

export type Withdrawal = {
  id: string;
  toAddress: string;
  amount: string;
  fee: string;
  netAmount: string;
  status: WithdrawalStatus;
  /** The reason an admin gave, when rejected. */
  reason: string | null;
  txHash: string | null;
  createdAt: string;
  sentAt: string | null;
};

export type UsdtTransaction = {
  id: string;
  amount: string;
  kind: 'deposit' | 'membership_purchase' | 'extra_runs_purchase' | 'commission' | 'withdrawal' | 'withdrawal_reversal' | 'adjustment' | 'legacy_import';
  createdAt: string;
  generation: number | null;
  fromUsername: string | null;
  txHash: string | null;
};

export type RunDownline = {
  generations: number;
  /** False when the member's membership has lapsed: their share stays with the platform. */
  earning: boolean;
  members: {
    /** Only meaningful inside one answer; `parent` is the key of the member they joined under, null for under you. */
    key?: string;
    parent?: string | null;
    username: string | null;
    generation: number;
    joinedAt: string;
    active: boolean;
  }[];
  /**
   * The member's old AURA RUN team that is not in their ALLI Run team yet (after their old account was moved).
   * `parent` is a key from `members`, another stand-in's key, or null (under you). Older servers do not send it.
   */
  oldTeam?: {
    key: string;
    parent: string | null;
    /** Their ALLI Run username, or the old email masked. */
    label: string;
    generation: number;
    status: StandInStatus;
    active: boolean;
  }[];
};

export interface AccountApi {
  get(): Promise<Account>;
  setUsername(username: string): Promise<{ username: string }>;
  setPassword(password: string): Promise<void>;
  buyMembership(idempotencyKey: string): Promise<PurchaseResult>;
  buyExtraRuns(quantity: number, idempotencyKey: string): Promise<PurchaseResult>;
  withdrawals(): Promise<Withdrawal[]>;
  requestWithdrawal(toAddress: string, amount: string, idempotencyKey: string): Promise<Withdrawal>;
  cancelWithdrawal(id: string): Promise<void>;
  transactions(): Promise<UsdtTransaction[]>;
  downline(): Promise<RunDownline>;
}

const live: AccountApi = {
  get: () => request('/v1/account'),
  setUsername: (username) => request('/v1/account/username', { method: 'PUT', body: { username } }),
  setPassword: (password) => request('/v1/account/password', { method: 'PUT', body: { password } }),
  buyMembership: (idempotencyKey) => request('/v1/account/membership', { method: 'POST', idempotencyKey }),
  buyExtraRuns: (quantity, idempotencyKey) =>
    request('/v1/account/extra-runs', { method: 'POST', body: { quantity }, idempotencyKey }),
  withdrawals: () => request('/v1/account/withdrawals'),
  requestWithdrawal: (toAddress, amount, idempotencyKey) =>
    request('/v1/account/withdrawals', { method: 'POST', body: { toAddress, amount }, idempotencyKey }),
  cancelWithdrawal: (id) => request(`/v1/account/withdrawals/${id}/cancel`, { method: 'POST' }),
  transactions: () => request('/v1/account/transactions'),
  downline: () => request('/v1/account/downline'),
};

// ---- Mock: an in-memory account, so every screen works with no backend. Amounts kept in micro-USDT. ----

const MICRO = 1_000_000;
const toMicro = (s: string) => Math.round(Number(s) * MICRO);
const fromMicro = (n: number) => String(Math.round(n) / MICRO);

const state: { account: Account; withdrawals: Withdrawal[]; transactions: UsdtTransaction[]; seen: Map<string, PurchaseResult | Withdrawal> } = {
  account: {
    email: 'demo@alli.app',
    username: null,
    joinedAt: new Date(Date.now() - 40 * 86_400_000).toISOString(),
    hasPassword: false,
    needsPassword: true,
    sponsor: 'somchai',
    balance: '42.5',
    depositAddress: '0x3fA1b2C3d4E5f60718293a4B5c6D7e8F90a1B2c3',
    membership: { active: false, expiresAt: null },
    runCredits: 0,
    referralLink: null,
    membershipPrice: '25',
    membershipDays: 30,
    runCyclesPerMembership: 30,
    extraRuns: { price: '0.8333333', onSale: true, maxPerMonth: 300, boughtThisMonth: 0 },
    withdrawals: { enabled: true, min: '10', fee: '1', dailyLimit: '1000' },
  },
  withdrawals: [],
  transactions: [
    { id: '2', amount: '2.5', kind: 'commission', createdAt: new Date(Date.now() - 86_400_000).toISOString(), generation: 1, fromUsername: 'mali_runs', txHash: null },
    { id: '1', amount: '40', kind: 'deposit', createdAt: new Date(Date.now() - 3 * 86_400_000).toISOString(), generation: null, fromUsername: null, txHash: `0x${'a1'.repeat(32)}` },
  ],
  seen: new Map(),
};

let nextId = 3;
function book(amountMicro: number, kind: UsdtTransaction['kind']): void {
  state.account.balance = fromMicro(toMicro(state.account.balance) + amountMicro);
  state.transactions.unshift({
    id: String(nextId++), amount: fromMicro(amountMicro), kind, createdAt: new Date().toISOString(), generation: null, fromUsername: null, txHash: null,
  });
}

function debit(priceMicro: number): void {
  if (toMicro(state.account.balance) < priceMicro) throw new Error('Insufficient balance');
}

const mock: AccountApi = {
  get: () => delay(structuredClone(state.account)),

  async setUsername(username) {
    if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) throw new Error('Username must be 3–20 characters: letters, numbers and _ only');
    if (state.account.username) throw new Error('Your username is already set and cannot be changed');
    state.account.username = username;
    state.account.referralLink = `https://alliapp.io/r/${username}`;
    return delay({ username });
  },

  async setPassword(password) {
    if (password.length < 8) throw new Error('Use at least 8 characters');
    state.account.hasPassword = true;
    state.account.needsPassword = false;
    return delay(undefined);
  },

  async buyMembership(key) {
    const seen = state.seen.get(key);
    if (seen) return delay({ ...(seen as PurchaseResult), duplicate: true });
    const price = toMicro(state.account.membershipPrice);
    debit(price);
    book(-price, 'membership_purchase');
    const base = state.account.membership.expiresAt && Date.parse(state.account.membership.expiresAt) > Date.now()
      ? Date.parse(state.account.membership.expiresAt) : Date.now();
    const expiresAt = new Date(base + state.account.membershipDays * 86_400_000).toISOString();
    state.account.membership = { active: true, expiresAt };
    state.account.runCredits += state.account.runCyclesPerMembership;
    const result: PurchaseResult = {
      purchaseId: `mock-${key}`, price: state.account.membershipPrice, membershipExpiresAt: expiresAt,
      runCyclesAdded: state.account.runCyclesPerMembership, commissions: [],
    };
    state.seen.set(key, result);
    return delay(result, 600);
  },

  async buyExtraRuns(quantity, key) {
    const seen = state.seen.get(key);
    if (seen) return delay({ ...(seen as PurchaseResult), duplicate: true });
    if (!state.account.membership.active) throw new Error('You need an active membership to buy extra run cycles');
    const left = state.account.extraRuns.maxPerMonth - state.account.extraRuns.boughtThisMonth;
    if (quantity > left) throw new Error(`You can buy up to ${state.account.extraRuns.maxPerMonth} extra run cycles a month (${left} left this month)`);
    const price = Math.round(toMicro(state.account.extraRuns.price) * quantity);
    debit(price);
    book(-price, 'extra_runs_purchase');
    state.account.runCredits += quantity;
    state.account.extraRuns.boughtThisMonth += quantity;
    const result: PurchaseResult = { purchaseId: `mock-${key}`, price: fromMicro(price), runCyclesAdded: quantity, commissions: [] };
    state.seen.set(key, result);
    return delay(result, 600);
  },

  withdrawals: () => delay(structuredClone(state.withdrawals)),

  async requestWithdrawal(toAddress, amount, key) {
    const seen = state.seen.get(key);
    if (seen) return delay(seen as Withdrawal);
    if (!/^0x[0-9a-fA-F]{40}$/.test(toAddress)) throw new Error('Enter a valid BNB Chain (BEP-20) address');
    const w = state.account.withdrawals;
    const amt = toMicro(amount);
    if (!(amt > 0)) throw new Error('Enter a valid amount');
    if (amt < toMicro(w.min)) throw new Error(`The minimum withdrawal is ${w.min} USDT`);
    debit(amt);
    book(-amt, 'withdrawal');
    const row: Withdrawal = {
      id: String(nextId++), toAddress, amount: fromMicro(amt), fee: w.fee, netAmount: fromMicro(amt - toMicro(w.fee)),
      status: 'pending_review', reason: null, txHash: null, createdAt: new Date().toISOString(), sentAt: null,
    };
    state.withdrawals.unshift(row);
    state.seen.set(key, row);
    return delay(row, 600);
  },

  async cancelWithdrawal(id) {
    const row = state.withdrawals.find((w) => w.id === id);
    if (!row || row.status !== 'pending_review') throw new Error('This withdrawal can no longer be cancelled');
    row.status = 'cancelled';
    book(toMicro(row.amount), 'withdrawal_reversal');
    return delay(undefined);
  },

  transactions: () => delay(structuredClone(state.transactions)),

  downline: () =>
    delay({
      generations: 4,
      earning: state.account.membership.active,
      members: [
        { username: 'mali_runs', generation: 1, joinedAt: new Date(Date.now() - 9 * 86_400_000).toISOString(), active: true },
        { username: null, generation: 2, joinedAt: new Date(Date.now() - 4 * 86_400_000).toISOString(), active: false },
      ],
    }),
};

export const accountApi: AccountApi = isMock ? mock : isAllirun ? allirunAccount : live;
