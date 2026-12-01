import { isAllirun } from '@/config/env';
import { ApiError, delay, request } from './client';
import type {
  DewResult,
  Grove,
  Orchard,
  PickAllResult,
  PickPage,
  PickResult,
  PlantResult,
  SellResult,
  TreeKind,
} from '@/features/garden/orchard/types';

/**
 * The Garden v2 surface (docs/garden-staking-design.md). Every call that moves money carries an Idempotency-Key, so a tap
 * that is retried after a lost answer happens once. The server decides everything: the phone reports that a member
 * tapped, never what a fruit is worth.
 */
export interface OrchardApi {
  get(): Promise<Orchard>;
  picks(cursor?: string | null): Promise<PickPage>;
  plantCherries(trees: number, key: string): Promise<PlantResult>;
  /** Picks the oldest ripe fruit on one grove and reveals its amount. */
  pick(groveId: string, key: string): Promise<PickResult>;
  pickAll(key: string): Promise<PickAllResult>;
  /** After the lock: picks every fruit and pays the ALLI fixed at planting. */
  sell(groveId: string, key: string): Promise<SellResult>;
  /** The one daily activity at launch: the first one grows every seed into a tree. */
  morningDew(): Promise<DewResult>;
}

// --- live (ALLIAPP-Current, src/routes/me.js) -------------------------------------------------

type LiveGrove = {
  id: number; tree: TreeKind; trees: number; status: Grove['status']; stage: 'seed' | 'tree';
  plantedAt: string | null; lockUntil: string | null; canSell: boolean;
  alliReturnedOnSale: string | null; pricePerTree: string | null; priceCurrency: 'ALLI' | 'USDT' | null;
  note: string | null; pickedTotal: string; picked30d: string; fruit: { ripe: number; green: number };
};
type LiveOrchard = {
  enabled: boolean;
  cherry: { open: boolean; pricePerTree: string; maxTrees: number; alliPriceUsdt: string; alliReturnedPerTree: string | null };
  mango: { pricePerTree: string };
  lockMonths: number;
  rain: { ratio: number };
  groves: LiveGrove[];
};

const num = (v: string | number | null | undefined) => (v === null || v === undefined ? 0 : Number(v));
const ms = (v: string | null) => (v ? new Date(v).getTime() : null);

export function toGrove(g: LiveGrove): Grove {
  return {
    id: String(g.id), tree: g.tree, trees: g.trees, status: g.status, stage: g.stage,
    plantedAt: ms(g.plantedAt), lockUntil: ms(g.lockUntil), canSell: g.canSell,
    alliReturnedOnSale: g.alliReturnedOnSale === null ? null : num(g.alliReturnedOnSale),
    pricePerTree: g.pricePerTree === null ? null : num(g.pricePerTree), priceCurrency: g.priceCurrency,
    note: g.note, pickedTotal: num(g.pickedTotal), picked30d: num(g.picked30d), fruit: { ripe: g.fruit.ripe, green: g.fruit.green },
  };
}

export const allirunOrchard: OrchardApi = {
  async get() {
    const o = await request<LiveOrchard>('/api/me/garden');
    return {
      enabled: o.enabled,
      cherry: {
        open: o.cherry.open, pricePerTree: num(o.cherry.pricePerTree), maxTrees: o.cherry.maxTrees,
        alliPriceUsdt: num(o.cherry.alliPriceUsdt), alliReturnedPerTree: o.cherry.alliReturnedPerTree === null ? null : num(o.cherry.alliReturnedPerTree),
      },
      mango: { pricePerTree: num(o.mango.pricePerTree) },
      lockMonths: o.lockMonths,
      rain: o.rain,
      groves: o.groves.map(toGrove),
    };
  },
  async picks(cursor) {
    const r = await request<{ items: { id: number; stakeId: number; tree: TreeKind; trees: number; amount: string; sale: boolean; createdAt: string }[]; nextCursor: number | null }>(
      `/api/me/garden/picks${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
    );
    return {
      items: r.items.map((i) => ({ id: String(i.id), groveId: String(i.stakeId), tree: i.tree, trees: i.trees, amount: num(i.amount), sale: i.sale, at: new Date(i.createdAt).getTime() })),
      nextCursor: r.nextCursor === null ? null : String(r.nextCursor),
    };
  },
  async plantCherries(trees, key) {
    const r = await request<{ stakeId: number; trees: number; usdtPaid: string; alliReturnedOnSale: string; lockUntil: string; repeated?: boolean }>('/api/me/garden/cherry', {
      method: 'POST', body: { trees }, idempotencyKey: key,
    });
    return { stakeId: String(r.stakeId), trees: r.trees, usdtPaid: num(r.usdtPaid), alliReturnedOnSale: num(r.alliReturnedOnSale), lockUntil: new Date(r.lockUntil).getTime(), repeated: !!r.repeated };
  },
  async pick(groveId, key) {
    const r = await request<{ amount: string; balance: string; repeated: boolean }>(`/api/me/garden/trees/${encodeURIComponent(groveId)}/pick`, { method: 'POST', idempotencyKey: key });
    return { amount: num(r.amount), balance: num(r.balance), repeated: r.repeated };
  },
  async pickAll(key) {
    const r = await request<{ amount: string; balance: string; repeated: boolean; groves: number }>('/api/me/garden/pick-all', { method: 'POST', idempotencyKey: key });
    return { amount: num(r.amount), balance: num(r.balance), repeated: r.repeated, groves: r.groves };
  },
  async sell(groveId, key) {
    const r = await request<{ alliReturned: string; fruitPicked: string; alliBalance: string; repeated: boolean }>(`/api/me/garden/trees/${encodeURIComponent(groveId)}/sell`, { method: 'POST', idempotencyKey: key });
    return { alliReturned: num(r.alliReturned), fruitPicked: num(r.fruitPicked), alliBalance: num(r.alliBalance), repeated: r.repeated };
  },
  morningDew: () => request('/api/me/garden/activities/morning-dew', { method: 'POST' }),
};

// --- mock (the demo, and `npm run web`) ------------------------------------------------------

const DAY = 86_400_000;
const NOW = () => Date.now();

/** What a mock grove holds, kept apart from the Grove the app sees: the app never gets an unpicked amount. */
type Held = { grove: Grove; fruit: number[]; green: number[] };

let held: Held[] = [];
let usdtBalance = 412.5;
let alliBalance = 0;
let picks: PickPage['items'] = [];
let seq = 100;
const seen = new Map<string, unknown>();

function seed(): void {
  const now = NOW();
  held = [
    {
      grove: {
        id: 'mango-1', tree: 'mango', trees: 3, status: 'active', stage: 'tree', plantedAt: now - 62 * DAY, lockUntil: now + 118 * DAY, canSell: false,
        alliReturnedOnSale: 3_000_000, pricePerTree: 1_000_000, priceCurrency: 'ALLI', note: null, pickedTotal: 41.2, picked30d: 17.4, fruit: { ripe: 0, green: 0 },
      },
      fruit: [0.37, 0.52, 0.29, 0.61, 0.44, 0.33, 0.48],
      green: [0.21],
    },
    {
      grove: {
        id: 'cherry-1', tree: 'cherry', trees: 2, status: 'active', stage: 'seed', plantedAt: now - 2 * DAY, lockUntil: now + 178 * DAY, canSell: false,
        alliReturnedOnSale: 4000, pricePerTree: 100, priceCurrency: 'USDT', note: null, pickedTotal: 0, picked30d: 0, fruit: { ripe: 0, green: 0 },
      },
      fruit: [0.08, 0.11],
      green: [],
    },
  ];
  usdtBalance = 412.5;
  alliBalance = 0;
  picks = [{ id: 'p1', groveId: 'mango-1', tree: 'mango', trees: 3, amount: 0.41, sale: false, at: now - 3 * DAY }];
  seen.clear();
}
seed();

const view = (h: Held): Grove => ({ ...h.grove, fruit: { ripe: h.fruit.length, green: h.green.length } });
const once = <T>(key: string, run: () => T): T => {
  if (seen.has(key)) return { ...(seen.get(key) as object), repeated: true } as T;
  const result = run();
  seen.set(key, result);
  return result;
};
const find = (id: string) => {
  const h = held.find((x) => x.grove.id === id);
  if (!h) throw new ApiError('Tree not found', 404);
  return h;
};
const sum = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) * 1e6) / 1e6;

const mock: OrchardApi = {
  get: () =>
    delay<Orchard>({
      enabled: true,
      cherry: { open: true, pricePerTree: 100, maxTrees: 0, alliPriceUsdt: 0.05, alliReturnedPerTree: 2000 },
      mango: { pricePerTree: 1_000_000 },
      lockMonths: 6,
      rain: { ratio: 1.2 },
      groves: held.map(view).map((g) => ({ ...g, canSell: g.status === 'active' && !!g.lockUntil && g.lockUntil <= NOW() })),
    }),
  picks: () => delay({ items: [...picks].sort((a, b) => b.at - a.at), nextCursor: null }, 200),
  async plantCherries(trees, key) {
    return delay(once(key, () => {
      const cost = trees * 100;
      if (cost > usdtBalance) throw new ApiError('Insufficient balance', 402);
      usdtBalance -= cost;
      const now = NOW();
      const id = `cherry-${++seq}`;
      held.push({
        grove: { id, tree: 'cherry', trees, status: 'active', stage: 'seed', plantedAt: now, lockUntil: now + 182 * DAY, canSell: false, alliReturnedOnSale: trees * 2000, pricePerTree: 100, priceCurrency: 'USDT', note: null, pickedTotal: 0, picked30d: 0, fruit: { ripe: 0, green: 0 } },
        fruit: [], green: [],
      });
      return { stakeId: id, trees, usdtPaid: cost, alliReturnedOnSale: trees * 2000, lockUntil: now + 182 * DAY, repeated: false };
    }), 600);
  },
  async pick(groveId, key) {
    return delay(once(key, () => {
      const h = find(groveId);
      const amount = h.fruit.shift();
      if (amount === undefined) throw new ApiError('No fruit is ripe yet.', 409);
      usdtBalance += amount;
      h.grove.pickedTotal += amount; h.grove.picked30d += amount;
      picks.push({ id: `p${++seq}`, groveId, tree: h.grove.tree, trees: h.grove.trees, amount, sale: false, at: NOW() });
      return { amount, balance: usdtBalance, repeated: false };
    }), 250);
  },
  async pickAll(key) {
    return delay(once(key, () => {
      let total = 0; let groves = 0;
      for (const h of held.filter((x) => x.grove.status === 'active' && x.fruit.length)) {
        const amount = sum(h.fruit); h.fruit = [];
        total += amount; groves += 1;
        h.grove.pickedTotal += amount; h.grove.picked30d += amount;
        picks.push({ id: `p${++seq}`, groveId: h.grove.id, tree: h.grove.tree, trees: h.grove.trees, amount, sale: false, at: NOW() });
      }
      if (!groves) throw new ApiError('No fruit is ripe yet.', 409);
      usdtBalance += total;
      return { amount: sum([total]), balance: usdtBalance, repeated: false, groves };
    }), 300);
  },
  async sell(groveId, key) {
    return delay(once(key, () => {
      const h = find(groveId);
      if (!h.grove.lockUntil || h.grove.lockUntil > NOW()) throw new ApiError('This tree is still locked.', 409);
      const fruit = sum([...h.fruit, ...h.green]);
      usdtBalance += fruit; alliBalance += h.grove.alliReturnedOnSale ?? 0;
      h.grove.status = 'sold';
      return { alliReturned: h.grove.alliReturnedOnSale ?? 0, fruitPicked: fruit, alliBalance, repeated: false };
    }), 500);
  },
  async morningDew() {
    let grown = 0;
    for (const h of held) if (h.grove.status === 'active' && h.grove.stage === 'seed') { h.grove.stage = 'tree'; grown += 1; }
    return delay({ playedToday: false, grown }, 300);
  },
};

/** Test hook: put the mock back as it started. */
export const resetMockOrchard = seed;
/** Test hook: the mock's USDT balance. */
export const mockOrchardBalance = () => usdtBalance;

export const orchardApi: OrchardApi = isAllirun ? allirunOrchard : mock;
