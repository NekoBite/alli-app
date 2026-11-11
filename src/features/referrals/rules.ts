import type { PayoutCurrency, ReferralProgramId } from './types';

/**
 * Referral program rules, and the commission split with roll-up.
 *
 * Pure and shared with the server (server/src/shared/referrals.ts), which is the only place a
 * commission is booked. Rates are basis points so the split stays exact in integer units; amounts
 * are bigint in the token's smallest unit (18-decimal USDT and ALLI on BSC).
 *
 * `ratesBps` here are DEFAULTS. The server's `referral_rates` table (migration 007) is authoritative:
 * a rate set there takes over from its effective date, and each commission row records the rate it
 * was booked at. The app reads the live rates from `GET /v1/referrals/rates` and falls back to these
 * until it has them. Rates for Garden, Market and Card are proposals the client will tune.
 */
export type ProgramRules = {
  program: ReferralProgramId;
  /** Invite code prefix: RUN-, GRD-, MKT-, CRD-. */
  codePrefix: string;
  title: string;
  /** What pays, in plain words. */
  trigger: string;
  /** Paid generations, Gen 1 first, in basis points of the commissionable amount. */
  ratesBps: readonly number[];
  /** `seed` = paid in the currency the seed was bought in. */
  currency: PayoutCurrency | 'seed' | 'order';
  /** Card starts as a waitlist. */
  live: boolean;
};

export const REFERRAL_RULES: Record<ReferralProgramId, ProgramRules> = {
  run: {
    program: 'run',
    codePrefix: 'RUN',
    title: 'ALLI RUN',
    trigger:
      'Paid in USDT to your balance the moment someone in your Run team buys or renews a membership, and on extra runs they buy (percent levels only).',
    ratesBps: [2000, 1000, 1000, 1000],
    currency: 'USDT',
    live: true,
  },
  garden: {
    program: 'garden',
    codePrefix: 'GRD',
    title: 'Garden',
    trigger:
      'Paid when someone in your Garden team buys seeds. ALLI seeds pay in ALLI; Premium (USDT) seeds pay in USDT.',
    ratesBps: [2000, 500, 500],
    currency: 'seed',
    live: true,
  },
  market: {
    program: 'market',
    codePrefix: 'MKT',
    title: 'Marketplace',
    trigger:
      'Paid on every completed order your Market team places, from the platform fee. Shared product links count too.',
    ratesBps: [100, 50],
    currency: 'order',
    live: true,
  },
  card: {
    program: 'card',
    codePrefix: 'CRD',
    title: 'ALLI Card',
    trigger:
      'Proposed: 5 USDT when a friend activates their card, plus 0.2% of their card spend (Gen 1 only). Final rates at launch.',
    ratesBps: [20],
    currency: 'USDT',
    live: false,
  },
};

export const PROGRAM_ORDER: ReferralProgramId[] = ['run', 'garden', 'market', 'card'];

/**
 * One ALLI RUN commission level, as the server's settings hold it (server/src/custody/settings.ts):
 * a percent of the purchase, or a fixed USDT amount. Level 1 is the direct sponsor.
 */
export type CommissionLevel = { type: 'percent' | 'fixed'; value: string };

/**
 * The rates in force, per program. ALLI RUN's commission is the settings' levels, which can be a
 * fixed USDT amount; `runLevels` carries them exactly, and `run` is their percent part in basis points.
 */
export type ReferralRates = Record<ReferralProgramId, readonly number[]> & { runLevels?: readonly CommissionLevel[] };

export function defaultRates(): ReferralRates {
  return {
    run: REFERRAL_RULES.run.ratesBps,
    garden: REFERRAL_RULES.garden.ratesBps,
    market: REFERRAL_RULES.market.ratesBps,
    card: REFERRAL_RULES.card.ratesBps,
  };
}

/** Deepest generation a program may pay. A tree can be deeper; only this many earn. */
export const MAX_GENERATIONS = 8;

/**
 * Whether a rate set is one the server will accept. Null when it is fine, otherwise why not.
 * The sum is bounded because the rates are shares of one purchase: past 100% the project would pay
 * out more than the buyer paid.
 */
export function validateRates(ratesBps: readonly number[]): string | null {
  if (!Array.isArray(ratesBps) || ratesBps.length < 1) return 'Give at least one generation a rate.';
  if (ratesBps.length > MAX_GENERATIONS) return `At most ${MAX_GENERATIONS} generations can earn.`;
  if (!ratesBps.every((bps) => Number.isInteger(bps) && bps >= 0 && bps <= 10_000)) {
    return 'Each rate is a whole number of basis points between 0 and 10,000 (100 = 1%).';
  }
  if (ratesBps.reduce((a, b) => a + b, 0) > 10_000) return 'The rates add up to more than 100% of the purchase.';
  return null;
}

const pct = (bps: number) => `${(bps / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}%`;

/**
 * "20% to Gen 1, 10% each to Gen 2–4": the rates in words, grouping neighbours that pay the same.
 * Generated, never typed, so the screen cannot say one thing while the server pays another.
 */
export function describeRates(ratesBps: readonly number[]): string {
  const parts: string[] = [];
  for (let i = 0; i < ratesBps.length; ) {
    let j = i;
    while (j + 1 < ratesBps.length && ratesBps[j + 1] === ratesBps[i]) j += 1;
    parts.push(i === j ? `${pct(ratesBps[i]!)} to Gen ${i + 1}` : `${pct(ratesBps[i]!)} each to Gen ${i + 1}–${j + 1}`);
    i = j + 1;
  }
  return parts.join(', ');
}

const levelText = (l: CommissionLevel) =>
  l.type === 'percent' ? pct(Number(l.value) * 100) : `${Number(l.value).toLocaleString('en-US', { maximumFractionDigits: 6 })} USDT`;

/** "10% to Gen 1, 1 USDT each to Gen 2–3": ALLI RUN's levels in words, grouping neighbours that pay the same. */
export function describeLevels(levels: readonly CommissionLevel[]): string {
  const parts: string[] = [];
  const same = (a: CommissionLevel, b: CommissionLevel) => a.type === b.type && Number(a.value) === Number(b.value);
  for (let i = 0; i < levels.length; ) {
    let j = i;
    while (j + 1 < levels.length && same(levels[j + 1]!, levels[i]!)) j += 1;
    const text = levelText(levels[i]!);
    parts.push(i === j ? `${text} to Gen ${i + 1}` : `${text} each to Gen ${i + 1}–${j + 1}`);
    i = j + 1;
  }
  return parts.join(', ');
}

const unset = (levels: readonly CommissionLevel[]) => levels.every((l) => Number(l.value) === 0);

/** "10% / 5%", "1 USDT": Gen 1 then the deeper level(s), as the hub prints them. */
export function formatLevels(levels: readonly CommissionLevel[]): string {
  const [first, ...rest] = levels;
  if (!first || unset(levels)) return '—';
  return [levelText(first), ...new Set(rest.map(levelText))].join(' / ');
}

/** What pays, then how much, for the program screens. The card's proposal states its own terms. */
export function triggerText(program: ReferralProgramId, ratesBps: readonly number[], runLevels?: readonly CommissionLevel[]): string {
  const rules = REFERRAL_RULES[program];
  if (program === 'run' && runLevels) {
    if (runLevels.length === 0 || unset(runLevels)) return `${rules.trigger} Commission rates have not been set yet.`;
    return `${rules.trigger} ${describeLevels(runLevels)}.`;
  }
  if (program === 'card' || ratesBps.length === 0) return rules.trigger;
  return `${rules.trigger} ${describeRates(ratesBps)}.`;
}

/** "20% of every membership they buy": the one-line promise on banners and the share sheet. */
export function youGetText(program: ReferralProgramId, ratesBps: readonly number[], runLevels?: readonly CommissionLevel[]): string {
  if (program === 'run' && runLevels) {
    const level = runLevels[0];
    if (!level || unset(runLevels)) return '';
    return level.type === 'percent'
      ? `${levelText(level)} of every membership they buy`
      : `${levelText(level)} for every membership they buy`;
  }
  const first = ratesBps[0];
  if (first === undefined) return '';
  switch (program) {
    case 'run':
      return `${pct(first)} of every membership they buy`;
    case 'garden':
      return `${pct(first)} of their seed purchases`;
    case 'market':
      return `${pct(first)} of every order they place`;
    case 'card':
      return 'Proposed: 5 USDT per activation';
  }
}

/** "20% / 10%", "1% / 0.5%": Gen 1 then the deeper rate(s), as the hub prints them. */
export function formatRates(ratesBps: readonly number[]): string {
  const [first, ...rest] = ratesBps;
  if (first === undefined) return '—';
  const deeper = [...new Set(rest)];
  return [pct(first), ...deeper.map(pct)].join(' / ');
}

export function inviteLink(code: string): string {
  return `alli.app/r/${code}`;
}

/** An upline member as the split sees them: who they are and whether they qualify right now. */
export type UplineMember = { id: string; qualified: boolean };

export type CommissionPayout = {
  memberId: string;
  /** The generation whose share this is (1 = the buyer's direct sponsor). */
  generation: number;
  amount: bigint;
  /** Set when the share rolled up from an unqualified member at that generation. */
  rolledUpFrom?: string;
};

export type CommissionSplit = {
  payouts: CommissionPayout[];
  /** Unqualified Gen 1 shares, and roll-ups that found nobody qualified above. */
  treasury: bigint;
  /** Shares with no sponsor at that depth: never paid, stay with the project. */
  unassigned: bigint;
};

/**
 * Splits one commissionable amount up the buyer's sponsor chain.
 *
 * `upline` is the chain above the buyer, direct sponsor first, as deep as the tree goes (deeper
 * than the paid generations, because a share can roll past them). Qualification is judged by the
 * caller at payout time.
 *
 * The rule (docs/referral-programs.md §3): generation g's share goes to the g-th sponsor if they
 * qualify. An unqualified Gen 1 sponsor's share goes to the treasury. An unqualified deeper
 * sponsor's share rolls up to the nearest qualified member above them, with no depth limit; if
 * there is none it goes to the treasury.
 */
export function splitCommission(
  amount: bigint,
  ratesBps: readonly number[],
  upline: readonly UplineMember[],
): CommissionSplit {
  if (amount < 0n) throw new Error('Commission base cannot be negative.');
  const payouts: CommissionPayout[] = [];
  let treasury = 0n;
  let unassigned = 0n;

  ratesBps.forEach((bps, index) => {
    const generation = index + 1;
    const share = (amount * BigInt(bps)) / 10_000n;
    if (share === 0n) return;
    const member = upline[index];
    if (!member) {
      unassigned += share;
      return;
    }
    if (member.qualified) {
      payouts.push({ memberId: member.id, generation, amount: share });
      return;
    }
    if (generation === 1) {
      treasury += share;
      return;
    }
    const receiver = upline.slice(index + 1).find((m) => m.qualified);
    if (receiver) {
      payouts.push({ memberId: receiver.id, generation, amount: share, rolledUpFrom: member.id });
    } else {
      treasury += share;
    }
  });

  return { payouts, treasury, unassigned };
}

/** Total paid to one member by a split: their own share plus anything that rolled up to them. */
export function paidTo(split: CommissionSplit, memberId: string): bigint {
  return split.payouts.filter((p) => p.memberId === memberId).reduce((sum, p) => sum + p.amount, 0n);
}

/**
 * A new code for a program: prefix + six characters from an alphabet without look-alikes
 * (no 0/O, 1/I/L). `random` returns an integer in [0, n); the server passes a CSPRNG.
 */
export function makeInviteCode(prefix: string, random: (n: number) => number): string {
  const alphabet = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  let body = '';
  for (let i = 0; i < 6; i += 1) body += alphabet[random(alphabet.length)];
  return `${prefix}-${body}`;
}

/** Masks an e-mail for a downline list: two characters, stars, and the domain. */
export function maskEmail(email: string): string {
  const [user = '', domain = ''] = email.split('@');
  const head = user.slice(0, 2);
  return `${head}${'*'.repeat(Math.max(3, user.length - 2))}${domain ? `@${domain}` : ''}`;
}
