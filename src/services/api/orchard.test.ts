const mockRequests: { path: string; options?: { method?: string; body?: unknown; idempotencyKey?: string } }[] = [];
let mockAnswer: unknown = {};
jest.mock('./client', () => ({
  ...jest.requireActual('./client'),
  delay: <T,>(v: T) => Promise.resolve(v),
  request: async (path: string, options?: unknown) => { mockRequests.push({ path, options: options as never }); return mockAnswer; },
}));

// eslint-disable-next-line import/first
import { allirunOrchard, mockOrchardAlli, orchardApi, resetMockOrchard } from './orchard';

describe('the live Garden adapter', () => {
  beforeEach(() => { mockRequests.length = 0; });

  it('maps the portfolio: every pool, the member\'s share, and fruit counts without amounts', async () => {
    mockAnswer = {
      enabled: true, lockMonths: 3, membershipPrice: '25', alliPriceUsdt: '0.0001', alliBalance: '5000000', activeMember: true,
      pools: [{ pool: 'members', name: 'OTC stakers (Apple)', currency: 'ALLI', access: 'whitelist', whitelistOnly: true, requireMembership: false, whitelisted: true, open: true, canStake: true, returnCurrency: 'ALLI', returnPerSeed: '1000000', terms: 't', seedSize: '1000000', capSeeds: 1000,
        seedsStaked: 10, room: 990, pctOfSale: '4', perMembership: '1', perSeedPerMembership: '0.001', mySeeds: 10, myShare: 0.01, myPerMembership: '0.01' }],
      groves: [{ id: 7, pool: 'members', seeds: 10, status: 'active', source: 'self', stage: 'seed', plantedAt: '2026-12-01T00:00:00.000Z', lockUntil: '2027-03-01T00:00:00.000Z',
        canUnstake: false, returned: '165.03', returnCurrency: 'USDT', note: null, fruit: 3, pickedTotal: '0' }],
      portfolio: { seeds: 10, alliStaked: '10000000', usdtTreeAlli: '0', usdtReturned: '165.03', fruitReady: 1, pickedTotal: '0', perMembership: '0.01' },
    };
    const o = await allirunOrchard.get();
    expect(mockRequests[0]!.path).toBe('/api/me/garden');
    expect(o.pools[0]).toMatchObject({ pool: 'members', access: 'whitelist', whitelisted: true, seedSize: 1_000_000, myShare: 0.01, myPerMembership: 0.01, perMembership: 1 });
    expect(o.groves[0]).toMatchObject({ id: '7', fruit: 3, returned: 165.03, returnCurrency: 'USDT', lockUntil: Date.UTC(2027, 2, 1) });
    expect(o.pools[0]).toMatchObject({ returnCurrency: 'ALLI', returnPerSeed: 1_000_000, terms: 't' });
    expect(o.portfolio.usdtReturned).toBe(165.03);
    expect(o.portfolio.perMembership).toBe(0.01);
  });

  it('stakes, buys USDT seeds and takes out with the Idempotency-Key it is given; picking up takes none', async () => {
    mockAnswer = { stakeId: 9, pool: 'public', seeds: 2 };
    await allirunOrchard.stake('public', 2, 'k1', 't');
    await allirunOrchard.buyUsdtSeeds('members', 1, 'k2', 'u');
    mockAnswer = { returned: '55', returnCurrency: 'USDT', alliBalance: '1000000', usdtBalance: '405', seedsLeft: 1, repeated: false };
    expect(await allirunOrchard.unstake('9', 1, 'k3')).toEqual({ returned: 55, returnCurrency: 'USDT', balance: 405, seedsLeft: 1, repeated: false });
    mockAnswer = { amount: '0.02', sales: 2, balance: '10.02', trees: [{ stakeId: 9, pool: 'public', amount: '0.02' }] };
    expect((await allirunOrchard.pickUp()).amount).toBe(0.02);
    expect(mockRequests.map((r) => [r.path, r.options?.body, r.options?.idempotencyKey])).toEqual([
      ['/api/me/garden/stake', { pool: 'public', seeds: 2, terms: 't' }, 'k1'],
      ['/api/me/garden/usdt', { pool: 'members', seeds: 1, terms: 'u' }, 'k2'],
      ['/api/me/garden/stakes/9/unstake', { seeds: 1 }, 'k3'],
      ['/api/me/garden/pick-up', {}, undefined],
    ]);
  });
});

describe('the mock Garden', () => {
  beforeEach(() => resetMockOrchard());

  it('stakes ALLI into a pool and the share follows the seeds', async () => {
    const before = mockOrchardAlli();
    await orchardApi.stake('public', 10, 'a');
    expect((await orchardApi.stake('public', 10, 'a')).repeated).toBe(true);
    expect(mockOrchardAlli()).toBe(before - 10_000_000);
    const p = (await orchardApi.get()).pools.find((x) => x.pool === 'public')!;
    expect(p.mySeeds).toBe(40);
    expect(p.myShare).toBe(0.04);
  });

  it('picks up one planting free, all of them for the collect-all fee, and refuses to take out a locked stake', async () => {
    const before = mockOrchardAlli();
    const one = await orchardApi.pickUp('s-members');
    expect(one.feeAlli).toBe(0);
    const r = await orchardApi.pickUp();
    expect(r.amount).toBeCloseTo(0.255);
    expect(r.feeAlli).toBe(10);
    expect(mockOrchardAlli()).toBe(before - 10);
    await expect(orchardApi.pickUp()).rejects.toThrow(/No fruit/);
    await expect(orchardApi.unstake('s-members', 1, 'x')).rejects.toThrow(/locked/);
    const out = await orchardApi.unstake('s-public', 5, 'y');
    expect(out.returned).toBe(5_000_000);
  });

  it('reports the owner\'s dividends: the demo owner holds a tenth of the owner\'s pool', async () => {
    const r = await orchardApi.dividends('owner');
    expect(r.share).toBe(0.1);
    expect(r.myPerMembership).toBeCloseTo(0.3);
    expect(r.series).toHaveLength(30);
    expect(r.totals.last7Days).toBeLessThanOrEqual(r.totals.last30Days);
  });
});
