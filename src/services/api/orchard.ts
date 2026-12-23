import { isAllirun } from '@/config/env';
import { ApiError, delay, request } from './client';
import type {
  DividendReport,
  DewResult,
  Grove,
  Orchard,
  PickPage,
  PickUpResult,
  Pool,
  PoolKey,
  StakeResult,
  UnstakeResult,
} from '@/features/garden/orchard/types';

/**
 * The Garden surface (docs/garden-staking-design.md, section 0). Staking and taking out carry an Idempotency-Key, so a
 * retried tap after a lost answer happens once. Picking up moves no money: the server paid it at each sale.
 */
export interface OrchardApi {
  get(): Promise<Orchard>;
  picks(cursor?: string | null): Promise<PickPage>;
  /** ALLI from the in-app balance, into a pool whose seeds are sold for ALLI. */
  stake(pool: PoolKey, seeds: number, key: string, terms?: string): Promise<StakeResult>;
  /** Seeds bought from the USDT balance, in a pool whose seeds are sold for USDT. */
  buyUsdtSeeds(pool: PoolKey, seeds: number, key: string, terms?: string): Promise<StakeResult>;
  /** After the lock: seeds out of one stake (all of them when `seeds` is omitted), paid out in the stake's currency. */
  unstake(groveId: string, seeds: number | undefined, key: string): Promise<UnstakeResult>;
  /** One planting (free), or every planting at once (the collect-all fee when more than one has fruit). */
  pickUp(groveId?: string): Promise<PickUpResult>;
  morningDew(): Promise<DewResult>;
  /** A member's dividends from one pool (the owner's, by default). */
  dividends(pool?: PoolKey): Promise<DividendReport>;
}

// --- live (ALLIAPP-Current, src/routes/me.js) -------------------------------------------------

type Num = string | number | null | undefined;
const num = (v: Num) => (v === null || v === undefined ? 0 : Number(v));
const ms = (v: string | null) => (v ? new Date(v).getTime() : null);

type LivePool = Omit<Pool, 'returnPerSeed' | 'seedSize' | 'pctOfSale' | 'perMembership' | 'myPerMembership'> & {
  returnPerSeed: string | null; seedSize: string; pctOfSale: string; perMembership: string; perSeedPerMembership: string; myPerMembership: string;
};
type LiveGrove = Omit<Grove, 'id' | 'plantedAt' | 'lockUntil' | 'returned' | 'pickedTotal'> & {
  id: number; plantedAt: string | null; lockUntil: string | null; returned: string | null; pickedTotal: string;
};
type LiveOrchard = {
  enabled: boolean; lockMonths: number; rewardDecimals?: number; membershipPrice: string; alliPriceUsdt: string; alliBalance: string; usdtBalance?: string; activeMember: boolean;
  collectAllFeeAlli?: string; referralVisible?: boolean; ownerView?: 'tree' | 'report'; pools: LivePool[]; groves: LiveGrove[];
  portfolio: { seeds: number; alliStaked: string; usdtTreeAlli: string; usdtReturned: string; fruitReady: number; pickedTotal: string; perMembership: string };
};

export function toOrchard(o: LiveOrchard): Orchard {
  return {
    enabled: o.enabled, lockMonths: o.lockMonths, rewardDecimals: o.rewardDecimals ?? 6, membershipPrice: num(o.membershipPrice), alliPriceUsdt: num(o.alliPriceUsdt),
    alliBalance: num(o.alliBalance), usdtBalance: num(o.usdtBalance), activeMember: o.activeMember, collectAllFeeAlli: num(o.collectAllFeeAlli), referralVisible: o.referralVisible !== false, ownerView: o.ownerView === 'tree' ? 'tree' : 'report',
    pools: o.pools.map((p) => ({
      pool: p.pool, name: p.name, currency: p.currency, access: p.access, open: p.open, canStake: p.canStake,
      whitelistOnly: !!p.whitelistOnly, requireMembership: !!p.requireMembership, whitelisted: !!p.whitelisted,
      returnCurrency: p.returnCurrency, returnPerSeed: p.returnPerSeed === null ? null : num(p.returnPerSeed), terms: p.terms,
      seedSize: num(p.seedSize), capSeeds: p.capSeeds, seedsStaked: p.seedsStaked, room: p.room,
      pctOfSale: num(p.pctOfSale), perMembership: num(p.perMembership), mySeeds: p.mySeeds, myShare: p.myShare, myPerMembership: num(p.myPerMembership),
    })),
    groves: o.groves.map((g) => ({
      id: String(g.id), pool: g.pool, seeds: g.seeds, status: g.status, source: g.source, stage: g.stage,
      plantedAt: ms(g.plantedAt), lockUntil: ms(g.lockUntil), canUnstake: g.canUnstake,
      returned: g.returned === null ? null : num(g.returned), returnCurrency: g.returnCurrency, note: g.note, fruit: g.fruit, pickedTotal: num(g.pickedTotal),
    })),
    portfolio: {
      seeds: o.portfolio.seeds, alliStaked: num(o.portfolio.alliStaked), usdtTreeAlli: num(o.portfolio.usdtTreeAlli), usdtReturned: num(o.portfolio.usdtReturned),
      fruitReady: o.portfolio.fruitReady, pickedTotal: num(o.portfolio.pickedTotal), perMembership: num(o.portfolio.perMembership),
    },
  };
}

type LiveStake = { stakeId: number; pool?: PoolKey; seeds: number; repeated?: boolean };
const toStake = (r: LiveStake, pool: PoolKey): StakeResult => ({ stakeId: String(r.stakeId), pool: r.pool ?? pool, seeds: r.seeds, repeated: !!r.repeated });

export const allirunOrchard: OrchardApi = {
  get: async () => toOrchard(await request<LiveOrchard>('/api/me/garden')),
  async picks(cursor) {
    const r = await request<{ items: { id: number; pool: PoolKey | null; amount: string; sales: number; createdAt: string }[]; nextCursor: number | null }>(
      `/api/me/garden/picks${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
    );
    return {
      items: r.items.map((i) => ({ id: String(i.id), pool: i.pool, amount: num(i.amount), sales: i.sales, at: new Date(i.createdAt).getTime() })),
      nextCursor: r.nextCursor === null ? null : String(r.nextCursor),
    };
  },
  stake: async (pool, seeds, key, terms) => toStake(await request<LiveStake>('/api/me/garden/stake', { method: 'POST', body: { pool, seeds, terms }, idempotencyKey: key }), pool),
  buyUsdtSeeds: async (pool, seeds, key, terms) => toStake(await request<LiveStake>('/api/me/garden/usdt', { method: 'POST', body: { pool, seeds, terms }, idempotencyKey: key }), pool),
  async unstake(groveId, seeds, key) {
    const r = await request<{ returned: string; returnCurrency: 'ALLI' | 'USDT'; alliBalance: string; usdtBalance: string; seedsLeft?: number; repeated: boolean }>(
      `/api/me/garden/stakes/${encodeURIComponent(groveId)}/unstake`,
      { method: 'POST', body: seeds === undefined ? {} : { seeds }, idempotencyKey: key },
    );
    return { returned: num(r.returned), returnCurrency: r.returnCurrency, balance: num(r.returnCurrency === 'USDT' ? r.usdtBalance : r.alliBalance), seedsLeft: r.seedsLeft ?? 0, repeated: r.repeated };
  },
  async pickUp(groveId) {
    const r = await request<{ amount: string; sales: number; balance: string; trees: { stakeId: number; pool: PoolKey; amount: string }[]; feeAlli?: string; alliBalance?: string }>(
      '/api/me/garden/pick-up', { method: 'POST', body: groveId ? { stakeId: groveId } : {} },
    );
    return {
      amount: num(r.amount), sales: r.sales, balance: num(r.balance), trees: r.trees.map((t) => ({ stakeId: String(t.stakeId), pool: t.pool, amount: num(t.amount) })),
      feeAlli: num(r.feeAlli), alliBalance: num(r.alliBalance),
    };
  },
  morningDew: () => request('/api/me/garden/activities/morning-dew', { method: 'POST' }),
  async dividends(pool = 'owner') {
    type Live = Omit<DividendReport, 'seedSize' | 'pctOfSale' | 'perMembership' | 'myPerMembership' | 'totals' | 'series' | 'latest' | 'stakes'> & {
      seedSize: string; pctOfSale: string; perMembership: string; myPerMembership: string;
      totals: { today: string; last7Days: string; last30Days: string; allTime: string; sales: number; averagePerSale: string };
      series: { day: string; amount: string; sales: number }[];
      latest: { id: number; amount: string; at: string }[];
      stakes: { id: number; seeds: number; status: 'active' | 'pending_approval'; plantedAt: string | null; lockUntil: string | null; alliReturned: string | null }[];
    };
    const r = await request<Live>(`/api/me/garden/dividends?pool=${encodeURIComponent(pool)}`);
    return {
      pool: r.pool, name: r.name, seeds: r.seeds, capSeeds: r.capSeeds, share: r.share, seedSize: num(r.seedSize), poolSeedsStaked: r.poolSeedsStaked,
      pctOfSale: num(r.pctOfSale), perMembership: num(r.perMembership), myPerMembership: num(r.myPerMembership),
      totals: {
        today: num(r.totals.today), last7Days: num(r.totals.last7Days), last30Days: num(r.totals.last30Days), allTime: num(r.totals.allTime),
        sales: r.totals.sales, averagePerSale: num(r.totals.averagePerSale),
      },
      series: r.series.map((d) => ({ day: d.day, amount: num(d.amount), sales: d.sales })),
      latest: r.latest.map((l) => ({ id: String(l.id), amount: num(l.amount), at: new Date(l.at).getTime() })),
      stakes: r.stakes.map((x) => ({ id: String(x.id), seeds: x.seeds, status: x.status, plantedAt: ms(x.plantedAt), lockUntil: ms(x.lockUntil), alliReturned: x.alliReturned === null ? null : num(x.alliReturned) })),
    };
  },
};

// --- mock (the demo, and `npm run web`) ------------------------------------------------------

const DAY = 86_400_000;
const NAMES: Record<PoolKey, string> = {
  members: 'OTC stakers (Apple)', public: 'ALLI RUN members (Orange)', investors: 'Investors (Mango)', owner: 'Owner (Diamond)', usdt: 'USDT tree (Cherry)',
};
const SPLIT: Record<PoolKey, { pct: number; seed: number; staked: number; open: boolean; access: Pool['access'] }> = {
  members: { pct: 4, seed: 1_000_000, staked: 310, open: true, access: 'whitelist' },
  public: { pct: 4, seed: 1_000_000, staked: 145, open: true, access: 'runMembers' },
  investors: { pct: 4, seed: 1_000_000, staked: 500, open: true, access: 'staff' },
  owner: { pct: 12, seed: 1_000_000, staked: 400, open: true, access: 'whitelist' },
  usdt: { pct: 0, seed: 100, staked: 0, open: false, access: 'anyone' },
};
const CAP = 1000;
/** The demo's collect-all fee, in ALLI. */
const COLLECT_FEE = 10;
const PRICE = 25;

/** Every demo tree comes out as ALLI: what was staked, or what the USDT buys at the demo's price. */
const backPerSeed = (pool: PoolKey) => (pool === 'usdt' ? SPLIT.usdt.seed / 0.0001 : SPLIT[pool].seed);
type Held = { grove: Grove; unpicked: number };
let held: Held[] = [];
let alliBalance = 0;
let usdtBalance = 0;
let picks: PickPage['items'] = [];
let seq = 100;
const seen = new Map<string, unknown>();

function seed(): void {
  const now = Date.now();
  const grove = (id: string, pool: PoolKey, seeds: number, ageDays: number, fruit: number, unpicked: number, stage: Grove['stage'] = 'tree'): Held => ({
    grove: {
      id, pool, seeds, status: 'active', source: pool === 'investors' || pool === 'owner' ? 'staff_otc' : 'self', stage,
      plantedAt: now - ageDays * DAY, lockUntil: now + (90 - ageDays) * DAY, canUnstake: ageDays >= 90,
      returned: seeds * backPerSeed(pool), returnCurrency: 'ALLI', note: null, fruit, pickedTotal: 3.2,
    },
    unpicked,
  });
  held = [
    grove('s-members', 'members', 10, 40, 6, 0.06), grove('s-public', 'public', 25, 95, 4, 0.1), grove('s-public-2', 'public', 5, 2, 1, 0.005, 'seed'),
    // The demo account is also the owner: the Diamond tree, with diamonds waiting to be collected.
    grove('s-owner', 'owner', 100, 30, 5, 0.15),
  ];
  alliBalance = 42_000_000;
  usdtBalance = 412.5;
  picks = [{ id: 'p1', pool: null, amount: 0.84, sales: 21, at: now - 3 * DAY }];
  seen.clear();
}
seed();

const once = <T>(key: string, run: () => T): T => {
  if (seen.has(key)) return { ...(seen.get(key) as object), repeated: true } as T;
  const result = run();
  seen.set(key, result);
  return result;
};
const find = (id: string) => {
  const h = held.find((x) => x.grove.id === id);
  if (!h) throw new ApiError('Stake not found', 404);
  return h;
};
const mine = (pool: PoolKey) => held.filter((h) => h.grove.pool === pool && h.grove.status === 'active').reduce((n, h) => n + h.grove.seeds, 0);
const round = (n: number) => Math.round(n * 1e8) / 1e8;

function plant(pool: PoolKey, seeds: number): StakeResult {
  const now = Date.now();
  const id = `s-${++seq}`;
  held.push({
    grove: { id, pool, seeds, status: 'active', source: 'self', stage: 'seed', plantedAt: now, lockUntil: now + 90 * DAY, canUnstake: false, returned: seeds * backPerSeed(pool), returnCurrency: 'ALLI', note: null, fruit: 0, pickedTotal: 0 },
    unpicked: 0,
  });
  SPLIT[pool].staked += seeds;
  return { stakeId: id, pool, seeds, repeated: false };
}

const mock: OrchardApi = {
  get() {
    const pools: Pool[] = (Object.keys(SPLIT) as PoolKey[]).map((key) => {
      const s = SPLIT[key];
      const my = mine(key);
      const perMembership = (PRICE * s.pct) / 100;
      const open = s.open && s.access !== 'staff';
      return {
        pool: key, name: NAMES[key], currency: key === 'usdt' ? 'USDT' : 'ALLI', access: s.access, open: s.open, canStake: open,
        // The demo member is an OTC staker on pool 1's whitelist and an ALLI RUN member.
        whitelistOnly: s.access === 'whitelist', requireMembership: s.access === 'runMembers', whitelisted: s.access === 'whitelist',
        returnCurrency: 'ALLI', returnPerSeed: backPerSeed(key), seedSize: s.seed, capSeeds: CAP, seedsStaked: s.staked, room: CAP - s.staked, pctOfSale: s.pct, perMembership,
        mySeeds: my, myShare: my / CAP, myPerMembership: (perMembership * my) / CAP,
      };
    });
    const active = held.filter((h) => h.grove.status === 'active');
    return delay<Orchard>({
      enabled: true, lockMonths: 3, rewardDecimals: 6, membershipPrice: PRICE, alliPriceUsdt: 0.0001, alliBalance, usdtBalance, activeMember: true, collectAllFeeAlli: COLLECT_FEE, referralVisible: true, ownerView: 'tree',
      pools,
      groves: held.map((h) => ({ ...h.grove })),
      portfolio: {
        seeds: active.reduce((n, h) => n + h.grove.seeds, 0),
        alliStaked: active.filter((h) => h.grove.pool !== 'usdt').reduce((n, h) => n + (h.grove.returned ?? 0), 0),
        usdtTreeAlli: active.filter((h) => h.grove.pool === 'usdt').reduce((n, h) => n + (h.grove.returned ?? 0), 0),
        usdtReturned: 0,
        fruitReady: held.filter((h) => h.unpicked > 0).length,
        pickedTotal: held.reduce((n, h) => n + h.grove.pickedTotal, 0),
        perMembership: pools.reduce((n, p) => n + p.myPerMembership, 0),
      },
    });
  },
  picks: () => delay({ items: [...picks].sort((a, b) => b.at - a.at), nextCursor: null }, 200),
  stake: async (pool, seeds, key) =>
    delay(once(key, () => {
      const cost = seeds * SPLIT[pool].seed;
      if (cost > alliBalance) throw new ApiError(`You need ${cost.toLocaleString('en-US')} ALLI in your ALLI APP balance`, 400);
      if (seeds > CAP - SPLIT[pool].staked) throw new ApiError('This pool is full.', 400);
      alliBalance -= cost;
      return plant(pool, seeds);
    }), 500),
  buyUsdtSeeds: async (pool, seeds, key) =>
    delay(once(key, () => {
      const cost = seeds * SPLIT[pool].seed;
      if (!SPLIT[pool].open) throw new ApiError('This pool is not open.', 403);
      if (cost > usdtBalance) throw new ApiError('Insufficient balance', 402);
      usdtBalance -= cost;
      return plant(pool, seeds);
    }), 500),
  unstake: async (groveId, seeds, key) =>
    delay(once(key, () => {
      const h = find(groveId);
      if (!h.grove.lockUntil || h.grove.lockUntil > Date.now()) throw new ApiError('This stake is still locked.', 409);
      const out = seeds ?? h.grove.seeds;
      if (out > h.grove.seeds) throw new ApiError(`This stake has ${h.grove.seeds} seeds`, 400);
      const alli = ((h.grove.returned ?? 0) * out) / h.grove.seeds;
      alliBalance += alli;
      h.grove.returned = (h.grove.returned ?? 0) - alli;
      h.grove.seeds -= out;
      SPLIT[h.grove.pool].staked -= out;
      if (h.grove.seeds === 0) {
        h.grove.status = 'sold';
        h.grove.seeds = out;
      }
      return { returned: alli, returnCurrency: 'ALLI' as const, balance: alliBalance, seedsLeft: h.grove.status === 'sold' ? 0 : h.grove.seeds, repeated: false };
    }), 500),
  async pickUp(groveId) {
    const ready = held.filter((h) => h.unpicked > 0 && (!groveId || h.grove.id === groveId));
    if (!ready.length) throw new ApiError('No fruit to pick up yet.', 409);
    const fee = !groveId && ready.length > 1 ? COLLECT_FEE : 0;
    if (fee > alliBalance) throw new ApiError(`Collecting every tree at once costs ${fee} ALLI. Pick up one tree at a time for free.`, 402);
    alliBalance -= fee;
    const amount = round(ready.reduce((n, h) => n + h.unpicked, 0));
    const sales = Math.max(...ready.map((h) => h.grove.fruit));
    const trees = ready.map((h) => ({ stakeId: h.grove.id, pool: h.grove.pool, amount: h.unpicked }));
    for (const h of ready) {
      h.grove.pickedTotal += h.unpicked;
      h.unpicked = 0;
      h.grove.fruit = 0;
    }
    picks.push({ id: `p${++seq}`, pool: groveId ? ready[0]!.grove.pool : null, amount, sales, at: Date.now() });
    return delay({ amount, sales, balance: usdtBalance, trees, feeAlli: fee, alliBalance }, 300);
  },
  async dividends(pool = 'owner') {
    const seeds = mine(pool);
    const per = (PRICE * SPLIT[pool].pct) / 100;
    const mineShare = seeds / CAP;
    const today = new Date();
    const series = Array.from({ length: 30 }, (_, i) => {
      const day = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - (29 - i)));
      const sales = 40 + ((i * 37) % 45); // a steady but uneven month of membership sales, for the demo
      return { day: day.toISOString().slice(0, 10), amount: round(sales * per * mineShare), sales };
    });
    const sum = (xs: { amount: number }[]) => round(xs.reduce((n, d) => n + d.amount, 0));
    const sales = series.reduce((n, d) => n + d.sales, 0);
    return delay<DividendReport>({
      pool, name: NAMES[pool], seeds, capSeeds: CAP, share: mineShare, seedSize: SPLIT[pool].seed, poolSeedsStaked: SPLIT[pool].staked,
      pctOfSale: SPLIT[pool].pct, perMembership: per, myPerMembership: per * mineShare,
      totals: { today: series.at(-1)!.amount, last7Days: sum(series.slice(-7)), last30Days: sum(series), allTime: sum(series), sales, averagePerSale: sales ? round(sum(series) / sales) : 0 },
      series,
      latest: Array.from({ length: 8 }, (_, i) => ({ id: `d${i}`, amount: round(per * mineShare), at: Date.now() - i * 41 * 60_000 })),
      stakes: held.filter((h) => h.grove.pool === pool && h.grove.status !== 'sold').map((h) => ({
        id: h.grove.id, seeds: h.grove.seeds, status: 'active' as const, plantedAt: h.grove.plantedAt, lockUntil: h.grove.lockUntil, alliReturned: h.grove.returned,
      })),
    });
  },
  async morningDew() {
    let grown = 0;
    for (const h of held) if (h.grove.status === 'active' && h.grove.stage === 'seed') { h.grove.stage = 'tree'; grown += 1; }
    return delay({ playedToday: false, grown }, 300);
  },
};

/** Test hook: put the mock back as it started. */
export function resetMockOrchard() {
  SPLIT.members.staked = 310; SPLIT.public.staked = 145; SPLIT.usdt.staked = 0; SPLIT.usdt.open = false;
  seed();
}
/** Test hook: the mock's ALLI balance. */
export const mockOrchardAlli = () => alliBalance;

export const orchardApi: OrchardApi = isAllirun ? allirunOrchard : mock;
