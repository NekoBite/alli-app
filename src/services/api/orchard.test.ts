const mockRequests: { path: string; options?: { method?: string; body?: unknown; idempotencyKey?: string } }[] = [];
let mockAnswer: unknown = {};
jest.mock('./client', () => ({
  ...jest.requireActual('./client'),
  delay: <T,>(v: T) => Promise.resolve(v),
  request: async (path: string, options?: unknown) => { mockRequests.push({ path, options: options as never }); return mockAnswer; },
}));

// eslint-disable-next-line import/first
import { allirunOrchard, mockOrchardBalance, orchardApi, resetMockOrchard } from './orchard';

describe('the live Garden adapter', () => {
  beforeEach(() => { mockRequests.length = 0; });

  it('maps the live view: numbers, dates and fruit counts, and nothing like an unpicked amount', async () => {
    mockAnswer = {
      enabled: true, lockMonths: 6, rain: { ratio: 1.1 }, mango: { pricePerTree: '1000000' },
      cherry: { open: true, pricePerTree: '100', maxTrees: 0, alliPriceUsdt: '0.05', alliReturnedPerTree: '2000' },
      groves: [{ id: 7, tree: 'cherry', trees: 2, status: 'active', stage: 'seed', plantedAt: '2026-12-01T00:00:00.000Z', lockUntil: '2027-06-01T00:00:00.000Z', canSell: false,
        alliReturnedOnSale: '4000', pricePerTree: '100', priceCurrency: 'USDT', note: null, pickedTotal: '0.5', picked30d: '0.5', fruit: { ripe: 3, green: 1 } }],
    };
    const o = await allirunOrchard.get();
    expect(mockRequests[0]!.path).toBe('/api/me/garden');
    expect(o.cherry).toEqual({ open: true, pricePerTree: 100, maxTrees: 0, alliPriceUsdt: 0.05, alliReturnedPerTree: 2000 });
    expect(o.groves[0]).toMatchObject({ id: '7', trees: 2, stage: 'seed', alliReturnedOnSale: 4000, fruit: { ripe: 3, green: 1 }, lockUntil: Date.UTC(2027, 5, 1) });
    expect(JSON.stringify(o)).not.toMatch(/unpicked|owed/i);
  });

  it('plants, picks, picks all and sells with the Idempotency-Key the caller gives', async () => {
    mockAnswer = { stakeId: 9, trees: 1, usdtPaid: '100', alliReturnedOnSale: '2000', lockUntil: '2027-06-01T00:00:00.000Z' };
    await allirunOrchard.plantCherries(1, 'k1');
    mockAnswer = { amount: '0.37', balance: '12.37', repeated: false };
    expect(await allirunOrchard.pick('7', 'k2')).toEqual({ amount: 0.37, balance: 12.37, repeated: false });
    mockAnswer = { amount: '1', balance: '13.37', repeated: false, groves: 2 };
    await allirunOrchard.pickAll('k3');
    mockAnswer = { alliReturned: '2000', fruitPicked: '0.1', alliBalance: '2000', repeated: false };
    await allirunOrchard.sell('7', 'k4');
    expect(mockRequests.map((r) => [r.path, r.options?.method, r.options?.idempotencyKey])).toEqual([
      ['/api/me/garden/cherry', 'POST', 'k1'],
      ['/api/me/garden/trees/7/pick', 'POST', 'k2'],
      ['/api/me/garden/pick-all', 'POST', 'k3'],
      ['/api/me/garden/trees/7/sell', 'POST', 'k4'],
    ]);
  });
});

describe('the mock Garden', () => {
  beforeEach(() => resetMockOrchard());

  it('reveals an amount only when a fruit is picked, and a repeated key credits once', async () => {
    const before = mockOrchardBalance();
    const o = await orchardApi.get();
    expect(JSON.stringify(o)).not.toMatch(/unpicked|owed/i);
    const g = o.groves.find((x) => x.fruit.ripe > 0)!;
    const first = await orchardApi.pick(g.id, 'same');
    const again = await orchardApi.pick(g.id, 'same');
    expect(again.repeated).toBe(true);
    expect(mockOrchardBalance()).toBeCloseTo(before + first.amount);
    expect((await orchardApi.get()).groves.find((x) => x.id === g.id)!.fruit.ripe).toBe(g.fruit.ripe - 1);
  });

  it('refuses to sell before the lock ends, and plants Cherries from the balance', async () => {
    await expect(orchardApi.sell('mango-1', 'a')).rejects.toThrow(/locked/);
    const r = await orchardApi.plantCherries(2, 'plant');
    expect(r.usdtPaid).toBe(200);
    await expect(orchardApi.plantCherries(100, 'too-much')).rejects.toThrow(/Insufficient/);
  });

  it('grows seeds with the morning dew', async () => {
    expect((await orchardApi.morningDew()).grown).toBe(1);
  });
});
