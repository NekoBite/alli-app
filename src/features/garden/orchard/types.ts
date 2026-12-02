/**
 * Garden v2, the member's side (docs/garden-staking-design.md). A tree is a stake: a Mango holds ALLI (planted by staff for
 * OTC investors), a Cherry costs USDT (planted by members). Both pay USDT fruit from every Run sale. The server owns the
 * money; this app counts fruit and shows what the server says. An unpicked amount is never sent, so it is never here.
 */
export type TreeKind = 'mango' | 'cherry';

/** One planting of N trees. */
export type Grove = {
  id: string;
  tree: TreeKind;
  trees: number;
  status: 'active' | 'sold' | 'pending_approval';
  /** A new planting is a seed until its owner does their first daily activity. Cosmetic: money never waits for it. */
  stage: 'seed' | 'tree';
  plantedAt: number | null;
  lockUntil: number | null;
  /** The lock has ended and the grove can be sold back. */
  canSell: boolean;
  /** ALLI a sell-back pays: fixed at planting and known from day one. */
  alliReturnedOnSale: number | null;
  pricePerTree: number | null;
  priceCurrency: 'ALLI' | 'USDT' | null;
  /** A note the staff left for the member (OTC plantings). */
  note: string | null;
  pickedTotal: number;
  picked30d: number;
  /** Fruit are counted, never valued. Green fruit are this hour's sales and cannot be picked yet. */
  fruit: { ripe: number; green: number };
};

export type Orchard = {
  /** Planting is open (staff switch). Picking and selling work whatever this says. */
  enabled: boolean;
  cherry: {
    open: boolean;
    pricePerTree: number;
    /** 0 = no maximum per member. */
    maxTrees: number;
    alliPriceUsdt: number;
    /** ALLI one Cherry returns on sale-back at today's ALLI price (it is fixed on planting day). */
    alliReturnedPerTree: number | null;
  };
  mango: { pricePerTree: number };
  lockMonths: number;
  /** Today's community rain against the 7-day average. Never the member's amount. */
  rain: { ratio: number };
  groves: Grove[];
};

export type PickResult = { amount: number; balance: number; repeated: boolean };
export type PickAllResult = PickResult & { groves: number };
export type PlantResult = { stakeId: string; trees: number; usdtPaid: number; alliReturnedOnSale: number; lockUntil: number; repeated: boolean };
export type SellResult = { alliReturned: number; fruitPicked: number; alliBalance: number; repeated: boolean };
export type DewResult = { playedToday: boolean; grown: number };

export type PickRow = { id: string; groveId: string; tree: TreeKind; trees: number; amount: number; sale: boolean; at: number };
export type PickPage = { items: PickRow[]; nextCursor: string | null };
