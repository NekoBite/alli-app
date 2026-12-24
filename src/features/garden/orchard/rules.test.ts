import { TREE_POOLS, collectAllLabel, fruitSprites, groveTitle, lockLabel, lockProgress, maxSeeds, needsMembership, picksCsv, plaqueTier, poolWho, seedShortfall, treePoolKeys, visiblePools, shareLabel, stakeBlock, stakeQuote } from './rules';
import type { Pool } from './types';

const DAY = 86_400_000;
const pool = (over: Partial<Pool> = {}): Pool => ({
  pool: 'public', name: 'ALLI RUN members', currency: 'ALLI', access: 'runMembers', whitelistOnly: false, requireMembership: true, whitelisted: false, open: true, canStake: true, seedSize: 1_000_000, capSeeds: 1000,
  seedsStaked: 0, room: 1000, pctOfSale: 4, perMembership: 1, mySeeds: 0, myShare: 0, myPerMembership: 0, returnCurrency: 'ALLI', returnPerSeed: 1_000_000, ...over,
});

describe('orchard rules', () => {
  it('names a grove by its tree and seeds', () => {
    expect(groveTitle({ pool: 'members', seeds: 1 })).toBe('Apple · 1 tree');
    expect(groveTitle({ pool: 'owner', seeds: 1000 })).toBe('Diamond · 1,000 trees');
    expect(collectAllLabel(1, 50)).toEqual({ label: 'Pick up your fruit', fee: 0 });
    expect(collectAllLabel(3, 50)).toEqual({ label: 'Collect all fruit · 3 plantings · 50 ALLI', fee: 50 });
  });

  it('tiers the plaque by seeds and draws at most 14 fruit', () => {
    expect([1, 10, 100].map(plaqueTier)).toEqual(['bronze', 'silver', 'gold']);
    expect(fruitSprites(40)).toEqual({ shown: 14, hidden: 26 });
  });

  it('matches the client\'s example: 10,000,000 ALLI of a 1,000,000,000 pool is 1 %, 0.01 USD of each 1 USD', () => {
    const q = stakeQuote(pool(), 10);
    expect(q.cost).toBe(10_000_000);
    expect(q.share).toBe(0.01);
    expect(q.perMembership).toBeCloseTo(0.01);
    expect(shareLabel(0.01)).toBe('1.00 %');
  });

  it('limits seeds by balance and by room in the pool', () => {
    expect(maxSeeds(25_000_000, pool())).toBe(25);
    expect(maxSeeds(25_000_000, pool({ room: 3 }))).toBe(3);
    expect(maxSeeds(999_999, pool())).toBe(0);
  });

  it('says who a pool is for from its own settings, so opening pool 2 to everyone shows', () => {
    expect(poolWho(pool())).toBe('ALLI RUN members');
    expect(poolWho(pool({ access: 'anyone', requireMembership: false }))).toBe('Open to everyone');
    expect(poolWho(pool({ pool: 'members', access: 'whitelist' }))).toBe('OTC stakers');
  });

  it('hides closed pools, except one the member already has trees in', () => {
    const closed = pool({ pool: 'members', open: false, canStake: false });
    const open = pool({ pool: 'public' });
    const mine = pool({ pool: 'investors', open: false, canStake: false, mySeeds: 3 });
    expect(visiblePools([closed, open, mine]).map((p) => p.pool)).toEqual(['public', 'investors']);
    expect(visiblePools([closed, open], [{ pool: 'members', status: 'active' }]).map((p) => p.pool)).toEqual(['members', 'public']);
    expect(visiblePools([closed, open], [{ pool: 'members', status: 'sold' }]).map((p) => p.pool)).toEqual(['public']);
  });

  it('shows the owner\'s pool as a tree only in tree view, and only to whoever holds or can stake in it', () => {
    expect(treePoolKeys('report')).toEqual(TREE_POOLS);
    expect(treePoolKeys('tree')).toContain('owner');
    const ownerPool = pool({ pool: 'owner', access: 'staff', open: true, canStake: false });
    expect(visiblePools([ownerPool]).length).toBe(0);
    expect(visiblePools([{ ...ownerPool, mySeeds: 2 }]).length).toBe(1);
    expect(visiblePools([{ ...ownerPool, canStake: true }]).length).toBe(1);
  });

  it('tells a member what one seed takes and what they are short', () => {
    expect(seedShortfall(250_000, pool())).toEqual({ need: 1_000_000, short: 750_000 });
    expect(seedShortfall(2_000_000, pool()).short).toBe(0);
    expect(seedShortfall(60, pool({ seedSize: 50 }), 3)).toEqual({ need: 150, short: 90 });
  });

  it('says why a pool cannot be staked', () => {
    expect(stakeBlock(pool({ access: 'staff', pool: 'owner' }), true)).toMatch(/given by the ALLI team/);
    expect(stakeBlock(pool(), false)).toMatch(/activate a membership/);
    expect(needsMembership(pool(), false)).toBe(true);
    const otc = pool({ pool: 'members', access: 'whitelist', whitelistOnly: true, requireMembership: false });
    expect(stakeBlock(otc, true)).toMatch(/whitelist/);
    expect(stakeBlock({ ...otc, whitelisted: true }, false)).toBeNull();
    expect(stakeBlock(pool({ room: 0 }), true)).toMatch(/full/);
    expect(stakeBlock(pool(), true)).toBeNull();
  });

  it('measures the lock', () => {
    expect(lockProgress(0, 90 * DAY, 45 * DAY)).toBeCloseTo(0.5);
    expect(lockLabel(10 * DAY, 8.5 * DAY)).toBe('2 days left');
    expect(lockLabel(10 * DAY, 11 * DAY)).toBe('Unlocked');
  });

  it('exports the statement as CSV', () => {
    expect(picksCsv([{ at: Date.UTC(2026, 11, 2), pool: 'members', amount: 0.02, sales: 2 }])).toBe('date,tree,sales,usdt\n2026-12-02T00:00:00.000Z,Apple,2,0.02');
  });

  it('draws every pool as a tree except the owner\'s', () => {
    expect(TREE_POOLS).toEqual(['members', 'public', 'investors', 'usdt']);
  });
});
