import { fruitSprites, groveTitle, lockLabel, lockProgress, maxPlantable, picksCsv, plantQuote, plaqueTier, rainLabel } from './rules';

const DAY = 86_400_000;

describe('orchard rules', () => {
  it('titles a grove by its size', () => {
    expect(groveTitle({ tree: 'cherry', trees: 1 })).toBe('Cherry tree');
    expect(groveTitle({ tree: 'mango', trees: 1200 })).toBe('Mango grove · 1,200 trees');
  });

  it('tiers the plaque by count, not by tree size', () => {
    expect([1, 9, 10, 99, 100].map(plaqueTier)).toEqual(['bronze', 'bronze', 'silver', 'silver', 'gold']);
  });

  it('draws at most 14 ripe fruit and counts the rest', () => {
    expect(fruitSprites({ ripe: 3, green: 1 })).toEqual({ ripeShown: 3, ripeHidden: 0, green: 1 });
    expect(fruitSprites({ ripe: 40, green: 0 })).toEqual({ ripeShown: 14, ripeHidden: 26, green: 0 });
  });

  it('measures the lock from planting to its end', () => {
    expect(lockProgress(0, 100 * DAY, 25 * DAY)).toBeCloseTo(0.25);
    expect(lockProgress(0, 100 * DAY, 200 * DAY)).toBe(1);
    expect(lockProgress(null, null, 5)).toBe(0);
    expect(lockLabel(10 * DAY, 8.5 * DAY)).toBe('2 days left');
    expect(lockLabel(10 * DAY, 9.5 * DAY)).toBe('1 day left');
    expect(lockLabel(10 * DAY, 11 * DAY)).toBe('Unlocked');
  });

  it('quotes a planting: the USDT cost and the ALLI a sell-back returns', () => {
    expect(plantQuote(3, 100, 0.05)).toEqual({ usdt: 300, alliReturned: 6000 });
    expect(plantQuote(3, 100, 0).alliReturned).toBeNull();
  });

  it('limits planting by balance and by the per-member maximum', () => {
    expect(maxPlantable(250, 100, 0, 0)).toBe(2);
    expect(maxPlantable(1000, 100, 5, 3)).toBe(2);
    expect(maxPlantable(1000, 100, 5, 9)).toBe(0);
  });

  it('describes rain as a ratio, never an amount', () => {
    expect([0, 0.3, 1, 2].map(rainLabel)).toEqual(['No rain yet today', 'Light rain today', 'Steady rain today', 'Heavy rain today']);
  });

  it('exports the statement as CSV', () => {
    const csv = picksCsv([{ at: Date.UTC(2026, 11, 1), tree: 'cherry', trees: 2, amount: 0.37, sale: false }]);
    expect(csv).toBe('date,tree,trees,usdt,kind\n2026-12-01T00:00:00.000Z,Cherry,2,0.37,pick');
  });
});
