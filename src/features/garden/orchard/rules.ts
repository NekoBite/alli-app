import type { Grove, Pool, PoolKey } from './types';

export const POOL_ORDER: readonly PoolKey[] = ['members', 'public', 'investors', 'owner', 'usdt'];

/** Pools drawn as trees. The owner's pool is a plain dividend, shown on its own dashboard instead. */
export const TREE_POOLS: readonly PoolKey[] = POOL_ORDER.filter((p) => p !== 'owner');

/** The pools drawn as trees now: the owner's pool is one only while the admin shows it as the Diamond tree. */
export const treePoolKeys = (ownerView: 'tree' | 'report'): readonly PoolKey[] => (ownerView === 'tree' ? POOL_ORDER : TREE_POOLS);

/** Each pool's tree. */
export const TREES: Record<PoolKey, { tree: string; icon: string; who: string }> = {
  members: { tree: 'Apple', icon: '🍎', who: 'OTC stakers' },
  public: { tree: 'Orange', icon: '🍊', who: 'ALLI RUN members' },
  investors: { tree: 'Mango', icon: '🥭', who: 'Investors' },
  owner: { tree: 'Diamond', icon: '💎', who: 'Owner' },
  usdt: { tree: 'Cherry', icon: '🍒', who: 'USDT tree' },
};

/** Who a pool is for, as the pool's own settings say now (the admin can open pool 2 to everyone). */
export function poolWho(pool: Pick<Pool, 'pool' | 'access'>): string {
  switch (pool.access) {
    case 'anyone': return 'Open to everyone';
    case 'runMembers': return 'ALLI RUN members';
    case 'whitelist': return pool.pool === 'members' ? 'OTC stakers' : 'Whitelisted members';
    default: return TREES[pool.pool].who;
  }
}

/** Closed pools are hidden, unless the member already has trees in one: those they keep seeing. */
export function visiblePools<T extends Pick<Pool, 'pool' | 'open' | 'mySeeds'> & Partial<Pick<Pool, 'canStake'>>>(pools: readonly T[], groves: readonly Pick<Grove, 'pool' | 'status'>[] = []): T[] {
  const holds = (p: T) => p.mySeeds > 0 || groves.some((g) => g.pool === p.pool && g.status !== 'sold');
  // The Diamond tree is the owner's: other members never see it, even while it is open.
  return pools.filter((p) => (p.pool === 'owner' ? holds(p) || ('canStake' in p && p.canStake === true) : p.open || holds(p)));
}

/** What a member must hold to stake one seed, and what they are short: any member may try, this tells them why they cannot yet. */
export function seedShortfall(balance: number, pool: Pick<Pool, 'seedSize'>, seeds = 1): { need: number; short: number } {
  const need = pool.seedSize * seeds;
  return { need, short: Math.max(0, need - balance) };
}

/** Most fruit drawn on a tree; the rest are counted beside it. */
export const MAX_FRUIT_SHOWN = 14;

export const treeName = (pool: PoolKey) => TREES[pool].tree;
export const treeIcon = (pool: PoolKey) => TREES[pool].icon;

/** "Apple · 10 trees". A tree is one seed of the pool (1,000,000 ALLI). */
export function groveTitle(g: Pick<Grove, 'pool' | 'seeds'>): string {
  return `${treeName(g.pool)} · ${g.seeds.toLocaleString('en-US')} tree${g.seeds === 1 ? '' : 's'}`;
}

/** How "Collect all" reads, and what it costs: free for one tree, the fee for more. */
export function collectAllLabel(treesWithFruit: number, feeAlli: number): { label: string; fee: number } {
  if (treesWithFruit <= 1) return { label: 'Pick up your fruit', fee: 0 };
  return { label: feeAlli > 0 ? `Collect all fruit · ${treesWithFruit} plantings · ${feeAlli.toLocaleString('en-US')} ALLI` : `Collect all fruit · ${treesWithFruit} plantings`, fee: feeAlli };
}

/** The plaque border by number of seeds, never a bigger tree. */
export function plaqueTier(seeds: number): 'bronze' | 'silver' | 'gold' {
  if (seeds >= 100) return 'gold';
  if (seeds >= 10) return 'silver';
  return 'bronze';
}

export function fruitSprites(fruit: number) {
  const n = Math.max(0, Math.floor(fruit));
  const shown = Math.min(n, MAX_FRUIT_SHOWN);
  return { shown, hidden: n - shown };
}

/** "1.00 %", "0.10 %". */
export const shareLabel = (share: number) => `${(share * 100).toFixed(share >= 0.1 ? 1 : 2)} %`;

/** 0 at planting, 1 when the lock ends. */
export function lockProgress(plantedAt: number | null, lockUntil: number | null, now: number): number {
  if (plantedAt === null || lockUntil === null || lockUntil <= plantedAt) return 0;
  return Math.min(1, Math.max(0, (now - plantedAt) / (lockUntil - plantedAt)));
}

export function lockLabel(lockUntil: number | null, now: number): string {
  if (!lockUntil) return '';
  const days = Math.ceil((lockUntil - now) / 86_400_000);
  if (days <= 0) return 'Unlocked';
  return days === 1 ? '1 day left' : `${days} days left`;
}

/** The most seeds a member can stake now: what they can pay for, and what room the pool has. */
export function maxSeeds(balance: number, pool: Pick<Pool, 'seedSize' | 'room'>): number {
  const byBalance = pool.seedSize > 0 ? Math.floor(balance / pool.seedSize + 1e-9) : 0;
  return Math.max(0, Math.min(byBalance, pool.room, 1_000_000));
}

/** What staking N more seeds would make the member's share and their pay per membership sale. */
export function stakeQuote(pool: Pick<Pool, 'seedSize' | 'capSeeds' | 'mySeeds' | 'perMembership'>, seeds: number) {
  const after = pool.mySeeds + seeds;
  return {
    cost: seeds * pool.seedSize,
    share: pool.capSeeds ? after / pool.capSeeds : 0,
    perMembership: pool.capSeeds ? (pool.perMembership * after) / pool.capSeeds : 0,
  };
}

/** Why a member cannot stake into a pool themselves, in one line, or null when they can. */
export function stakeBlock(pool: Pool, activeMember: boolean): string | null {
  if (pool.access === 'staff') return `${TREES[pool.pool].who}: given by the ALLI team.`;
  if (!pool.open) return 'Not open at the moment.';
  if (pool.whitelistOnly && !pool.whitelisted) return 'For OTC stakers on this tree\'s whitelist. Contact the ALLI team to join.';
  if (pool.requireMembership && !activeMember) return 'For ALLI RUN members: activate a membership to stake here.';
  if (pool.room <= 0) return 'This pool is full. Room opens when someone takes trees out.';
  return null;
}

/** The block is one a membership fixes (so the screen can offer one). */
export const needsMembership = (pool: Pool, activeMember: boolean) =>
  pool.access !== 'staff' && pool.open && (!pool.whitelistOnly || pool.whitelisted) && pool.requireMembership && !activeMember;

export function rainLabel(perMembership: number): string {
  return perMembership > 0 ? `${perMembership.toFixed(4)} USDT per membership sale` : 'Stake to share in every sale';
}

/** A fresh Idempotency-Key for one tap on a money button. */
export function newKey(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/** The Statement view as a CSV (the browser downloads it). */
export function picksCsv(rows: { at: number; pool: PoolKey | null; amount: number; sales: number }[]): string {
  const lines = rows.map((r) => [new Date(r.at).toISOString(), r.pool ? treeName(r.pool) : 'All trees', r.sales, r.amount.toString()].join(','));
  return ['date,tree,sales,usdt', ...lines].join('\n');
}
