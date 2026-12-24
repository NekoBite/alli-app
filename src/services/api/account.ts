import { isAllirun, isMock } from '@/config/env';
import type { StandInStatus } from '@/features/referrals/types';
import { allirunAccount } from './allirun';
import { delay, request } from './client';
import {
  transferAmountError,
  transferNoteError,
  transferRecipient,
  transferRecipientError,
  type MemberTransfer,
  type SentTransfer,
  type TransferCurrency,
  type TransferInput,
  type TransferRecipientLookup,
  type TransferSettings,
} from './transfers';

/** What a membership changes for this member beyond run cycles, by the rules staff have set. */
export type MembershipPerks = {
  /** Team commission is paid only while a membership is active. */
  commission: boolean;
  /** Without a membership only money the member deposited can be withdrawn. */
  withdrawals: boolean;
  /** The shoe tier a membership would move them up to, and whether it pays more stars per step; null when it is no step up. */
  shoe: { name: string; starsPerReward: number; stepsPerReward: number; better: boolean } | null;
};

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
  /** Absent on a back end that does not say. */
  membershipPerks?: MembershipPerks;
  extraRuns: { price: string; onSale: boolean; maxPerMonth: number; boughtThisMonth: number };
  withdrawals: { enabled: boolean; min: string; fee: string; dailyLimit: string };
  /**
   * Member-to-member transfers: the switch and per-currency limits. Absent on a back end from before
   * them, and then the transfer screen says they are not open.
   */
  transfers?: TransferSettings;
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
  /** USDT unless it is an ALLI withdrawal (older servers send none). */
  currency?: 'USDT' | 'ALLI';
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

/**
 * ALLI held in the ALLI APP balance (swapped from stars, or deposited as the ALLI token), and the rules for sending it to the
 * member's own wallet.
 */
export type AlliWithdrawalInfo = {
  /** ALLI held in the ALLI APP balance, a decimal string: from stars plus deposits, less withdrawals. */
  balance: string;
  /** All-time ALLI swapped from stars (and old AURA RUN credit), a decimal string. */
  fromStars: string;
  /** All-time ALLI deposited to the member's deposit address, a decimal string. */
  deposited: string;
  /** Where to send ALLI to deposit it: the same address as USDT deposits (null while ALLI deposits are off). */
  depositAddress: string | null;
  /** The ALLI token contract on BNB Smart Chain (null where the back end has none). */
  alliToken: string | null;
  enabled: boolean;
  min: string;
  fee: string;
  /** Per 24 h; '0' = no limit. */
  dailyLimit: string;
  /** False while all the member's ALLI stays in the ALLI APP balance (free tier: no active membership, deposited no ALLI). */
  allowed: boolean;
  /** Free tier: the most they may withdraw now (ALLI they deposited, less what they withdrew); null when no limit. */
  ownLimit: string | null;
  /** The wallet made at sign-up, offered as the destination. */
  walletAddress: string | null;
};

/** One change to the ALLI held in the ALLI APP balance. Amounts are decimal strings; what goes out is negative, or a withdrawal. */
export type AlliEntry = {
  id: string;
  kind: 'swap' | 'legacy_import' | 'deposit' | 'withdrawal' | 'withdrawal_reversal' | 'transfer_in' | 'transfer_out'
    | 'garden_stake' | 'garden_unstake' | 'garden_buyback' | 'garden_commission' | 'garden_collect_fee' | 'garden_sellback';
  amount: string;
  balanceAfter: string;
  /** Stars given up, for a swap. */
  stars: number | null;
  /** The on-chain transaction of a deposit, or of a withdrawal once sent. */
  txHash: string | null;
  createdAt: string;
};

/** The ALLI in the member's own wallet (made at sign-up), read on chain. `wallet` is null when it could not be read. */
export type AlliOwnWallet = { available: boolean; walletAddress: string | null; wallet: string | null };

export type UsdtTransaction = {
  id: string;
  amount: string;
  kind: 'deposit' | 'membership_purchase' | 'extra_runs_purchase' | 'commission' | 'withdrawal' | 'withdrawal_reversal' | 'adjustment' | 'legacy_import'
    | 'transfer_in' | 'transfer_out' | 'garden_plant' | 'garden_reward' | 'garden_commission' | 'garden_unstake' | 'garden_buyback';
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
   * The member's old AURA RUN team that is not in their ALLI APP team yet (after their old account was moved).
   * `parent` is a key from `members`, another stand-in's key, or null (under you). Older servers do not send it.
   */
  oldTeam?: {
    key: string;
    parent: string | null;
    /** Their ALLI APP username, or the old email masked. */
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
  /**
   * Sends USDT from the balance, or ALLI held in the app, to another member by @username or deposit
   * address. Instant and final: no fee, no review, and no way back. One idempotency key per attempt,
   * reused only to retry that same attempt.
   */
  sendTransfer(input: TransferInput, idempotencyKey: string): Promise<SentTransfer>;
  /** The member's transfers in one currency, newest first (`GET /api/me/transfers`). */
  transfers(currency?: TransferCurrency): Promise<MemberTransfer[]>;
  /**
   * Whether an address is another member's deposit address (`GET /api/me/transfers/lookup`). The
   * withdraw screen asks this before refusing an in-platform address: a member's address can be paid
   * instantly as a transfer instead. Returns "nobody's" where the back end has no transfers.
   */
  lookupTransferRecipient(address: string): Promise<TransferRecipientLookup>;
  /** Cancels a USDT or ALLI withdrawal still waiting for review. */
  cancelWithdrawal(id: string): Promise<void>;
  alliWithdrawalInfo(): Promise<AlliWithdrawalInfo>;
  alliWithdrawals(): Promise<Withdrawal[]>;
  requestAlliWithdrawal(toAddress: string, amount: string, idempotencyKey: string): Promise<Withdrawal>;
  /** Every change to the ALLI held in the ALLI APP balance: swaps, deposits, withdrawals. Absent where the back end has none. */
  alliHistory?(): Promise<AlliEntry[]>;
  /** The ALLI in the member's own wallet on chain. Absent where the back end cannot read the chain. */
  alliOwnWallet?(): Promise<AlliOwnWallet>;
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
  // The reference back end has no member-to-member transfers: refuse honestly instead of moving money it cannot move.
  async sendTransfer() {
    throw new Error('Member transfers are not available on this back end.');
  },
  transfers: async () => [],
  // The reference back end has no member-to-member transfers, so no address is a member's.
  lookupTransferRecipient: async () => ({ member: false, self: false, suspended: false, username: null }),
  cancelWithdrawal: (id) => request(`/v1/account/withdrawals/${id}/cancel`, { method: 'POST' }),
  alliWithdrawalInfo: () => request('/v1/account/alli-withdrawals/info'),
  alliWithdrawals: () => request('/v1/account/withdrawals?currency=ALLI'),
  requestAlliWithdrawal: (toAddress, amount, idempotencyKey) =>
    request('/v1/account/withdrawals', { method: 'POST', body: { toAddress, amount, currency: 'ALLI' }, idempotencyKey }),
  transactions: () => request('/v1/account/transactions'),
  downline: () => request('/v1/account/downline'),
};

// ---- Mock: an in-memory account, so every screen works with no backend. Amounts kept in micro-USDT. ----

/** The demo's ALLI held in the ALLI APP balance (10,000 from stars, 2,500 deposited), and its ALLI withdrawals. */
const alliState: { balance: number; fromStars: number; deposited: number; withdrawals: Withdrawal[] } = {
  balance: 12_500,
  fromStars: 10_000,
  deposited: 2_500,
  withdrawals: [],
};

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
    membershipPerks: { commission: true, withdrawals: false, shoe: { name: 'Silver', starsPerReward: 1, stepsPerReward: 200, better: false } },
    extraRuns: { price: '0.8333333', onSale: true, maxPerMonth: 300, boughtThisMonth: 0 },
    withdrawals: { enabled: true, min: '10', fee: '1', dailyLimit: '1000' },
    transfers: { enabled: true, usdt: { min: '1', dailyLimit: '500' }, alli: { min: '1000', dailyLimit: '0' } },
  },
  withdrawals: [],
  transactions: [
    { id: '2', amount: '2.5', kind: 'commission', createdAt: new Date(Date.now() - 86_400_000).toISOString(), generation: 1, fromUsername: 'mali_runs', txHash: null },
    { id: '1', amount: '40', kind: 'deposit', createdAt: new Date(Date.now() - 3 * 86_400_000).toISOString(), generation: null, fromUsername: null, txHash: `0x${'a1'.repeat(32)}` },
  ],
  seen: new Map(),
};

let nextId = 3;
/** The demo's member transfers: two that came in (so the screen shows both directions), and what it sends. */
const transferState: { history: MemberTransfer[]; seen: Map<string, SentTransfer> } = {
  history: [
    { id: 't-in-usdt', currency: 'USDT', amount: '10', note: null, direction: 'in', counterpart: '@somchai', createdAt: new Date(Date.now() - 86_400_000).toISOString() },
    { id: 't-in-alli', currency: 'ALLI', amount: '2500', note: 'Welcome!', direction: 'in', counterpart: '@mali_runs', createdAt: new Date(Date.now() - 2 * 86_400_000).toISOString() },
  ],
  seen: new Map(),
};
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

  // The demo has no deposit addresses, so an address never resolves to a member; sending by @username still works.
  lookupTransferRecipient: async () => ({ member: false, self: false, suspended: false, username: null }),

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

  async sendTransfer(input, key) {
    const seen = transferState.seen.get(key);
    if (seen) return delay({ ...seen, duplicate: true });
    const settings = state.account.transfers;
    if (!settings?.enabled) throw new Error('Transfers are not open yet.');
    const recipient = transferRecipient(input.to);
    if (!recipient) throw new Error(transferRecipientError(input.to) ?? 'Enter a @username or a 0x… deposit address.');
    const note = input.note?.trim() ?? '';
    const noteError = transferNoteError(note);
    if (noteError) throw new Error(noteError);
    const usdt = input.currency === 'USDT';
    const limits = usdt ? settings.usdt : settings.alli;
    const balance = usdt ? Number(state.account.balance) : alliState.balance;
    const amountError = transferAmountError(input.amount, { currency: input.currency, min: limits.min, balance });
    if (amountError) throw new Error(amountError);
    const counterpart = recipient.kind === 'username' ? `@${recipient.username}` : recipient.address;
    // The demo moves its own fixture balance, so a refused transfer is refused for the same reasons as live.
    let amount: string;
    if (usdt) {
      const micro = Math.min(toMicro(input.amount), toMicro(state.account.balance));
      state.account.balance = fromMicro(toMicro(state.account.balance) - micro);
      amount = fromMicro(micro);
    } else {
      alliState.balance -= Number(input.amount);
      amount = String(Number(input.amount));
    }
    const row: SentTransfer = {
      id: `mock-transfer-${nextId++}`,
      currency: input.currency,
      amount,
      note: note || null,
      direction: 'out',
      counterpart,
      // The demo has no member directory to resolve a deposit address against.
      toUsername: recipient.kind === 'username' ? recipient.username : '',
      createdAt: new Date().toISOString(),
      duplicate: false,
    };
    transferState.history.unshift({
      id: row.id, currency: row.currency, amount: row.amount, note: row.note, direction: 'out', counterpart, createdAt: row.createdAt,
    });
    transferState.seen.set(key, row);
    return delay(row, 600);
  },

  transfers: (currency) =>
    delay(
      structuredClone(
        (currency ? transferState.history.filter((t) => t.currency === currency) : transferState.history)
          .slice()
          .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
      ),
    ),

  async cancelWithdrawal(id) {
    const alli = alliState.withdrawals.find((w) => w.id === id);
    if (alli) {
      if (alli.status !== 'pending_review') throw new Error('This withdrawal can no longer be cancelled');
      alli.status = 'cancelled';
      alliState.balance += Number(alli.amount);
      return delay(undefined);
    }
    const row = state.withdrawals.find((w) => w.id === id);
    if (!row || row.status !== 'pending_review') throw new Error('This withdrawal can no longer be cancelled');
    row.status = 'cancelled';
    book(toMicro(row.amount), 'withdrawal_reversal');
    return delay(undefined);
  },

  alliWithdrawalInfo: () =>
    delay<AlliWithdrawalInfo>({
      balance: String(alliState.balance),
      fromStars: String(alliState.fromStars),
      deposited: String(alliState.deposited),
      depositAddress: state.account.depositAddress,
      alliToken: '0x823FD06ADaA5588140552C50e453885d35a5A1Fd',
      enabled: true,
      min: '1000',
      fee: '0',
      dailyLimit: '0',
      allowed: true,
      ownLimit: null,
      walletAddress: '0x7a3B9c2D1e4F5a6B7c8D9e0F1a2B3c4D5e6F7a8B',
    }),

  alliWithdrawals: () => delay(structuredClone(alliState.withdrawals)),

  alliHistory: () =>
    delay<AlliEntry[]>([
      ...alliState.withdrawals.map((w, i) => ({
        id: `w${i}`, kind: 'withdrawal' as const, amount: w.amount, balanceAfter: String(alliState.balance), stars: null, txHash: w.txHash, createdAt: w.createdAt,
      })),
      { id: 'd1', kind: 'deposit', amount: '2500', balanceAfter: '12500', stars: null, txHash: `0x${'ab'.repeat(32)}`, createdAt: new Date(Date.now() - 2 * 86_400_000).toISOString() },
      { id: 's1', kind: 'swap', amount: '10000', balanceAfter: '10000', stars: 40, txHash: null, createdAt: new Date(Date.now() - 9 * 86_400_000).toISOString() },
    ]),

  alliOwnWallet: () => delay<AlliOwnWallet>({ available: true, walletAddress: '0x7a3B9c2D1e4F5a6B7c8D9e0F1a2B3c4D5e6F7a8B', wallet: '750' }),

  async requestAlliWithdrawal(toAddress, amount, key) {
    const seen = state.seen.get(key);
    if (seen) return delay(seen as Withdrawal);
    if (!/^0x[0-9a-fA-F]{40}$/.test(toAddress)) throw new Error('Enter a valid BNB Chain (BEP-20) address');
    const amt = Number(amount);
    if (!(amt > 0)) throw new Error('Enter a valid amount');
    if (amt < 1000) throw new Error('The minimum withdrawal is 1000 ALLI');
    if (amt > alliState.balance) throw new Error('Not enough ALLI in your ALLI APP balance');
    alliState.balance -= amt;
    const row: Withdrawal = {
      id: String(nextId++), currency: 'ALLI', toAddress, amount: String(amt), fee: '0', netAmount: String(amt),
      status: 'pending_review', reason: null, txHash: null, createdAt: new Date().toISOString(), sentAt: null,
    };
    alliState.withdrawals.unshift(row);
    state.seen.set(key, row);
    return delay(row, 600);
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
