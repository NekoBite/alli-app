import type { Grove, TreeKind } from './types';

/** Most ripe fruit drawn on a tree; the rest are counted beside it, so a member away for a month sees a full tree, not a thousand sprites. */
export const MAX_FRUIT_SHOWN = 14;

export const treeName = (tree: TreeKind) => (tree === 'mango' ? 'Mango' : 'Cherry');
export const treeIcon = (tree: TreeKind) => (tree === 'mango' ? '🥭' : '🍒');

/** "Mango grove · 3 trees", or "Cherry tree" for one. */
export function groveTitle(grove: Pick<Grove, 'tree' | 'trees'>): string {
  return grove.trees === 1
    ? `${treeName(grove.tree)} tree`
    : `${treeName(grove.tree)} grove · ${grove.trees.toLocaleString('en-US')} trees`;
}

/** What the plaque shows for the size of a grove: a border by count, never a bigger tree. */
export function plaqueTier(trees: number): 'bronze' | 'silver' | 'gold' {
  if (trees >= 100) return 'gold';
  if (trees >= 10) return 'silver';
  return 'bronze';
}

/** How the ripe and green fruit are drawn: up to MAX_FRUIT_SHOWN ripe sprites, the rest counted. */
export function fruitSprites(fruit: { ripe: number; green: number }) {
  const ripe = Math.max(0, Math.floor(fruit.ripe));
  const shown = Math.min(ripe, MAX_FRUIT_SHOWN);
  return { ripeShown: shown, ripeHidden: ripe - shown, green: Math.max(0, Math.min(Math.floor(fruit.green), MAX_FRUIT_SHOWN)) };
}

/** 0 at planting, 1 when the lock ends. */
export function lockProgress(plantedAt: number | null, lockUntil: number | null, now: number): number {
  if (plantedAt === null || lockUntil === null || lockUntil <= plantedAt) return 0;
  return Math.min(1, Math.max(0, (now - plantedAt) / (lockUntil - plantedAt)));
}

/** "182 days left", "1 day left", or "Unlocked". */
export function lockLabel(lockUntil: number | null, now: number): string {
  if (!lockUntil) return '';
  const days = Math.ceil((lockUntil - now) / 86_400_000);
  if (days <= 0) return 'Unlocked';
  return days === 1 ? '1 day left' : `${days} days left`;
}

/** What planting N Cherries costs and what selling them back returns, at the ALLI price today. */
export function plantQuote(trees: number, pricePerTree: number, alliPriceUsdt: number) {
  const usdt = trees * pricePerTree;
  return { usdt, alliReturned: alliPriceUsdt > 0 ? usdt / alliPriceUsdt : null };
}

/** The most trees a member can add, given the balance and a maximum per member (0 = none) already held. */
export function maxPlantable(balance: number, pricePerTree: number, maxTrees: number, held: number): number {
  const byBalance = pricePerTree > 0 ? Math.floor(balance / pricePerTree) : 0;
  const byCap = maxTrees > 0 ? Math.max(0, maxTrees - held) : Number.POSITIVE_INFINITY;
  return Math.max(0, Math.min(byBalance, byCap, 100_000));
}

/** One sentence for the rain indicator: a ratio to the week's average, never an amount. */
export function rainLabel(ratio: number): string {
  if (ratio <= 0) return 'No rain yet today';
  if (ratio < 0.6) return 'Light rain today';
  if (ratio < 1.4) return 'Steady rain today';
  return 'Heavy rain today';
}

/** A fresh Idempotency-Key for one tap on a money button. A retry of the same tap reuses it. */
export function newKey(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/** The Statement view as a CSV (the browser downloads it). */
export function picksCsv(rows: { at: number; tree: TreeKind; trees: number; amount: number; sale: boolean }[]): string {
  const lines = rows.map((r) => [new Date(r.at).toISOString(), treeName(r.tree), r.trees, r.amount.toString(), r.sale ? 'sell-back' : 'pick'].join(','));
  return ['date,tree,trees,usdt,kind', ...lines].join('\n');
}
