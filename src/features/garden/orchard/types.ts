/**
 * The Garden: ALLI staking in five pools, each drawn as a tree (docs/garden-staking-design.md, section 0). Every ALLI APP
 * sale pays each pool a share of its price; a staker gets their seeds ÷ the pool size of it, straight into their USDT
 * wallet. Picking up the fruit shows what was paid. The server owns the money; this app shows what it says.
 */
export type PoolKey = 'members' | 'public' | 'investors' | 'owner' | 'usdt';

/**
 * Who stakes into a pool themselves: members on its whitelist, ALLI RUN members (an active membership), anyone, or only
 * staff on a member's behalf. Staff can give seeds in any pool.
 */
export type PoolAccess = 'whitelist' | 'runMembers' | 'anyone' | 'staff';

export type Pool = {
  pool: PoolKey;
  name: string;
  /** What a new seed is bought with, and what `seedSize` is in. Staff choose it per pool. */
  currency: 'ALLI' | 'USDT';
  access: PoolAccess;
  /** Staking here needs the pool's whitelist, an active ALLI RUN membership, or both. */
  whitelistOnly: boolean;
  requireMembership: boolean;
  /** This member is on the pool's whitelist. */
  whitelisted: boolean;
  /** Taking new seeds now (Garden on, pool open). */
  open: boolean;
  /** This member can stake here now. */
  canStake: boolean;
  seedSize: number;
  /** What one new seed comes out as after the lock, fixed on planting day. Null while it needs an ALLI price and none is set. */
  returnCurrency: 'ALLI' | 'USDT';
  returnPerSeed: number | null;
  /** The server's terms for a new seed. Sent back with a purchase, which it refuses if they have changed since. */
  terms?: string;
  capSeeds: number;
  seedsStaked: number;
  room: number;
  /** % of every sale this pool gets, and what that is at one membership. */
  pctOfSale: number;
  perMembership: number;
  mySeeds: number;
  /** mySeeds ÷ capSeeds. */
  myShare: number;
  /** What one membership sale pays this member from this pool. */
  myPerMembership: number;
};

/** One stake: seeds put in at one time, with its own lock. */
export type Grove = {
  id: string;
  pool: PoolKey;
  seeds: number;
  status: 'active' | 'sold' | 'pending_approval';
  source: 'self' | 'staff_otc';
  /** A seed until its owner does their first daily activity. Cosmetic: the money never waits for it. */
  stage: 'seed' | 'tree';
  plantedAt: number | null;
  lockUntil: number | null;
  canUnstake: boolean;
  /** What taking all of it out returns, and in what: fixed on planting day. */
  returned: number | null;
  returnCurrency: 'ALLI' | 'USDT';
  note: string | null;
  /** Sales paid since the last pick-up: the fruit on the tree. Counted, not valued, until picked up. */
  fruit: number;
  pickedTotal: number;
};

export type Orchard = {
  enabled: boolean;
  lockMonths: number;
  /** Decimals staff chose for Garden rewards below 0.1 USDT. */
  rewardDecimals: number;
  membershipPrice: number;
  alliPriceUsdt: number;
  alliBalance: number;
  /** The in-app USDT that seeds sold for USDT are paid from: what a top-up credits, not the wallet address on-chain. */
  usdtBalance: number;
  activeMember: boolean;
  /** ALLI charged for collecting more than one tree's fruit in one tap. 0 = free. One tree at a time is always free. */
  collectAllFeeAlli: number;
  /** False: the admin hid the Garden referral program, so no page offers it. */
  referralVisible: boolean;
  /** How the owner's pool is shown: as the Diamond tree, or as a dividend report only. */
  ownerView: 'tree' | 'report';
  pools: Pool[];
  groves: Grove[];
  portfolio: {
    seeds: number;
    alliStaked: number;
    /** ALLI held by seeds bought with USDT, in any pool (`alliStaked` is the rest). */
    usdtTreeAlli: number;
    /** USDT their seeds return, for those that come out as USDT. */
    usdtReturned: number;
    /** Stakes with fruit waiting to be picked up. */
    fruitReady: number;
    pickedTotal: number;
    /** What one membership sale pays this member across every pool. */
    perMembership: number;
  };
};

export type StakeResult = { stakeId: string; pool: PoolKey; seeds: number; repeated: boolean };
/** `balance`: the in-app balance it was paid into, in the same currency. */
export type UnstakeResult = { returned: number; returnCurrency: 'ALLI' | 'USDT'; balance: number; seedsLeft: number; repeated: boolean };
/** The popup after picking up: what was paid since the last pick-up. It is already in the wallet. */
export type PickUpResult = {
  amount: number;
  sales: number;
  balance: number;
  trees: { stakeId: string; pool: PoolKey; amount: number }[];
  /** ALLI charged for collecting every tree at once (0 for one tree). */
  feeAlli: number;
  alliBalance: number;
};
export type DewResult = { playedToday: boolean; grown: number };

export type PickRow = { id: string; pool: PoolKey | null; amount: number; sales: number; at: number };
export type PickPage = { items: PickRow[]; nextCursor: string | null };

/** A member's dividends from one pool: the owner's pool is shown this way instead of as a tree. */
export type DividendReport = {
  pool: PoolKey;
  name: string;
  seeds: number;
  capSeeds: number;
  share: number;
  seedSize: number;
  poolSeedsStaked: number;
  pctOfSale: number;
  perMembership: number;
  myPerMembership: number;
  totals: { today: number; last7Days: number; last30Days: number; allTime: number; sales: number; averagePerSale: number };
  /** One entry per day, oldest first. */
  series: { day: string; amount: number; sales: number }[];
  latest: { id: string; amount: number; at: number }[];
  stakes: { id: string; seeds: number; status: 'active' | 'pending_approval'; plantedAt: number | null; lockUntil: number | null; alliReturned: number | null }[];
};
