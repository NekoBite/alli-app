/**
 * The adapter between the app and the live ALLI APP back end: the right endpoints, the live field
 * names mapped to the app's, the session left to the cookie, and nothing paid that the live back end
 * does not pay.
 */
const mockStore = new Map<string, unknown>();
jest.mock('@/services/storage/kv', () => ({
  KEYS: { runHistory: 'alli.run.history' },
  kv: {
    get: async (k: string) => (mockStore.has(k) ? mockStore.get(k) : null),
    set: async (k: string, v: unknown) => void mockStore.set(k, v),
    remove: async (k: string) => void mockStore.delete(k),
  },
}));

// After the mock on purpose: the factory reads `mockStore`, which must exist when kv is first required.
// eslint-disable-next-line import/first
import { allirunAccount, allirunAuth, allirunReferrals, allirunRun, allirunWallet, exchangeGoogleCode, googleSignInUrl } from './allirun';

const ME = {
  email: 'runner@example.com',
  username: 'runner',
  joinedAt: '2026-11-01T00:00:00.000Z',
  role: 'member',
  hasPassword: false,
  needsPassword: true,
  walletAddress: null,
  onboarded: false,
  sponsor: 'somchai',
  balance: '12.500000000000000000',
  depositAddress: '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC',
  membership: { active: true, expiresAt: '2026-12-01T00:00:00.000Z' },
  runCycles: 7,
  stars: '3',
  webTestRun: true,
  runCyclesPerMembership: 30,
  commissionNeedsMembership: true,
  starValue: '1',
  referralLink: 'https://allirun.allicoin.io/r/runner',
  membershipPrice: '25',
  membershipDays: 30,
  extraRuns: { price: '0.84', onSale: true, maxPerMonth: 300, boughtThisMonth: 2 },
  withdrawals: { enabled: true, min: '10', fee: '1', dailyLimit: '1000' },
};

type Call = { url: string; method: string; body: unknown; headers: Record<string, string>; credentials?: string };
let calls: Call[] = [];
let routes: Record<string, unknown> = {};

beforeEach(() => {
  calls = [];
  mockStore.clear();
  routes = {
    'GET /api/me': ME,
    'POST /api/auth/verify': { ok: true, created: true, needsUsername: false, needsPassword: true },
    'GET /api/me/run-cycles': [
      { kind: 'run', amount: -1, createdAt: new Date().toISOString() },
      { kind: 'signup', amount: 1, createdAt: new Date().toISOString() },
    ],
    'POST /api/me/runs': { runId: 9, runCycles: 6, membershipActive: true, test: false, repeated: false },
    'GET /api/me/transactions': [
      { id: 4, amount: '5.000000000000000000', kind: 'commission', created_at: '2026-11-10T00:00:00.000Z', generation: 1, from_username: 'mali', tx_hash: null },
      { id: 3, amount: '20', kind: 'deposit', created_at: '2026-11-09T00:00:00.000Z', generation: null, from_username: null, tx_hash: '0xabc' },
    ],
    'GET /api/me/downline': {
      generations: 4,
      members: [
        { key: 'm1', parent: null, username: 'mali', generation: 1, joinedAt: '2026-11-05T00:00:00.000Z', active: true },
        { key: 'm2', parent: 'm1', username: null, generation: 2, joinedAt: '2026-11-06T00:00:00.000Z', active: false },
      ],
    },
  };
  global.fetch = jest.fn(async (full: string, init: RequestInit = {}) => {
    // The web build calls its own origin; under test the client puts the default host in front.
    const url = full.replace(/^https?:\/\/[^/]+/, '');
    const method = init.method ?? 'GET';
    calls.push({ url, method, body: init.body ? JSON.parse(String(init.body)) : undefined, headers: init.headers as Record<string, string>, credentials: init.credentials });
    const key = `${method} ${url}`;
    if (!(key in routes)) return { ok: false, status: 404, json: async () => ({ error: 'Not found' }) } as Response;
    return { ok: true, status: 200, json: async () => routes[key] } as Response;
  }) as unknown as typeof fetch;
});

describe('live ALLI APP adapter', () => {
  it('signs in with the emailed code and takes the session from the cookie, not a token', async () => {
    const session = await allirunAuth.verifyCode('runner@example.com', '123456', 'somchai');
    expect(calls[0]).toMatchObject({ url: '/api/auth/verify', method: 'POST', body: { email: 'runner@example.com', code: '123456', ref: 'somchai' } });
    expect(calls[0]!.headers.Authorization).toBeUndefined();
    expect(session.isNew).toBe(false); // no wallet is made at sign-up on the live site: no wallet screen, even before onboarding
    expect(session.needsPassword).toBe(true);
    expect(session.user.username).toBe('runner');
  });

  it('never hands out the wallet made at sign-up: the live site has no wallet of the member’s own', async () => {
    await expect(allirunWallet.getAccount()).rejects.toThrow(/Coming soon/);
    expect(calls).toHaveLength(0);
  });

  it('maps the live account to the app’s: run cycles are the app’s run credits', async () => {
    const a = await allirunAccount.get();
    expect(a.runCredits).toBe(7);
    expect(a.balance).toBe('12.500000000000000000');
    expect(a.referralLink).toBe('https://allirun.allicoin.io/r/runner');
  });

  it('says what a membership would change: the next shoe tier, commission, and free-tier withdrawals', async () => {
    const tiers = [
      { tier: 'leather', name: 'Leather', active: true, stepsPerReward: 200, starsPerReward: 1 },
      { tier: 'silver', name: 'Silver', active: true, stepsPerReward: 200, starsPerReward: 1 },
      { tier: 'gold', name: 'Gold', active: true, stepsPerReward: 200, starsPerReward: 2 },
    ];
    const lapsed = {
      ...ME,
      membership: { active: false, expiresAt: '2026-11-30T00:00:00.000Z' },
      shoeTiers: tiers,
      rewards: { ...tiers[0], tierName: 'Leather', dailyStarLimit: 0, runsPerRenewal: 1, stepCarry: 0 },
      tierProgress: { membershipActive: false, silverDirects: 2, goldDirectReferrals: 5 },
      alliWithdrawals: { enabled: true, min: '1', fee: '0', dailyLimit: '0', allowed: false, ownLimit: '0' },
    };
    routes['GET /api/me'] = lapsed;
    expect((await allirunAccount.get()).membershipPerks).toEqual({
      commission: true, withdrawals: true, shoe: { name: 'Silver', starsPerReward: 1, stepsPerReward: 200, better: false },
    });
    routes['GET /api/me'] = { ...lapsed, tierProgress: { ...lapsed.tierProgress, silverDirects: 5 } };
    expect((await allirunAccount.get()).membershipPerks?.shoe).toMatchObject({ name: 'Gold', better: true });
    // Staff already gave them Gold: a membership is no step up, so the popup must not offer it.
    routes['GET /api/me'] = { ...lapsed, rewards: { ...lapsed.rewards, tier: 'gold' } };
    expect((await allirunAccount.get()).membershipPerks?.shoe).toBeNull();
  });

  it('maps the live transaction rows (snake_case) to the app’s', async () => {
    const [commission] = await allirunAccount.transactions();
    expect(commission).toEqual({ id: '4', amount: '5.000000000000000000', kind: 'commission', createdAt: '2026-11-10T00:00:00.000Z', generation: 1, fromUsername: 'mali', txHash: null });
  });

  it('starts a run by using one run cycle, with the run id as the idempotency key', async () => {
    const r = await allirunRun.startRun!('run-abc');
    const call = calls.find((c) => c.url === '/api/me/runs')!;
    expect(call.method).toBe('POST');
    expect(call.body).toEqual({ source: 'app' });
    expect(call.headers['Idempotency-Key']).toBe('run-abc');
    expect(r.runsLeft).toBe(6);
  });

  it('opens a run that pays stars per 200 steps: the rules come back for the live counter', async () => {
    routes['POST /api/me/runs'] = {
      runId: 41, runCycles: 7, stepsPerReward: 200, starsPerReward: 1, carryStart: 50, dailyStarsLeft: null, limitReached: false,
      previous: { runId: 40, steps: 420, stepsCredited: 420, carryStart: 0, rewards: 2, stars: 2, carry: 20, stepsPerReward: 200, runCycles: 7, totalStars: 5, endReason: 'replaced' },
    };
    const r = await allirunRun.startRun!('run-xyz');
    expect(r.rules).toEqual({ serverRunId: '41', stepsPerReward: 200, starsPerReward: 1, carryStart: 50, runCycles: 7, dailyStarsLeft: null });
    expect(r.previous).toMatchObject({ stars: 2, totalStars: 5, endReason: 'replaced' });
  });

  it('saves the steps so far on the server and says when to stop', async () => {
    routes['POST /api/me/runs/41/checkpoint'] = { runId: 41, limitReached: true, finished: false };
    expect(await allirunRun.checkpointRun!('41', 812.7)).toEqual({ limitReached: true, finished: false });
    expect(calls.at(-1)).toMatchObject({ url: '/api/me/runs/41/checkpoint', method: 'POST', body: { steps: 812 } });
  });

  it('finishes the run on the server, which pays the stars, and keeps the run on the device', async () => {
    routes['POST /api/me/runs/41/finish'] = {
      runId: 41, steps: 650, stepsCredited: 650, carryStart: 0, rewards: 3, stars: 3, carry: 50, stepsPerReward: 200, runCycles: 4, totalStars: 6, endReason: 'stopped',
    };
    const startedAt = Date.now() - 600_000;
    const summary = await allirunRun.submitRun({
      id: 'run-2', serverRunId: '41', startedAt, endedAt: Date.now(), track: [], distanceMetres: 0, movingSeconds: 600, steps: 650,
      stepSamples: [{ timestamp: startedAt + 300_000, steps: 300 }, { timestamp: startedAt + 600_000, steps: 650 }],
    });
    expect(calls.find((c) => c.url === '/api/me/runs/41/finish')?.body).toEqual({ steps: 650 });
    expect(summary.reward.stars).toBe(3);
    expect(summary.stepReward).toMatchObject({ rewards: 3, carry: 50, runCycles: 4, totalStars: 6 });
    expect(summary.confirmed).toBe(true);
  });

  it('swaps stars for ALLI held in the ALLI APP balance, with a request key', async () => {
    routes['GET /api/me'] = { ...ME, alliBalance: '2.5', swap: { enabled: true, starValue: '1', alliPriceUsdt: '0.25', alliPerStar: '4', minStars: 1 } };
    expect(await allirunRun.getStarSwap!()).toEqual({ enabled: true, alliPerStar: 4, starValue: 1, minStars: 1, stars: 3, alliBalance: 2.5 });
    routes['POST /api/me/stars/swap'] = { stars: 2, alli: '8', starsLeft: 1, alliBalance: '10.5', repeated: false };
    expect(await allirunRun.swapStars!(2, 'swap-key')).toEqual({ stars: 2, alli: 8, starsLeft: 1, alliBalance: 10.5 });
    const call = calls.find((c) => c.url === '/api/me/stars/swap')!;
    expect(call.headers['Idempotency-Key']).toBe('swap-key');
    expect(call.body).toEqual({ stars: 2 });
  });

  it('reads the ALLI balance with its two sources, stars and deposits, and the address to deposit ALLI to', async () => {
    routes['GET /api/me'] = {
      ...ME,
      alliBalance: '3500.000000000000000000',
      alliSources: { stars: '1000', deposits: '2500' },
      alliToken: '0x823FD06ADaA5588140552C50e453885d35a5A1Fd',
      alliWithdrawals: { enabled: true, min: '1000', fee: '10', dailyLimit: '0', allowed: true, ownLimit: '2500' },
    };
    expect(await allirunAccount.alliWithdrawalInfo()).toMatchObject({
      balance: '3500.000000000000000000',
      fromStars: '1000',
      deposited: '2500',
      depositAddress: ME.depositAddress,
      alliToken: '0x823FD06ADaA5588140552C50e453885d35a5A1Fd',
      allowed: true,
      ownLimit: '2500',
    });
    // A back end from before ALLI deposits: all of it is from stars, and no address is offered for ALLI.
    routes['GET /api/me'] = { ...ME, alliBalance: '12', alliWithdrawals: { enabled: true, min: '1', fee: '0', dailyLimit: '0', allowed: true } };
    expect(await allirunAccount.alliWithdrawalInfo()).toMatchObject({ fromStars: '12', deposited: '0', depositAddress: null, ownLimit: null });
  });

  it('reads the ALLI history with transaction hashes, and the ALLI in the member\'s own wallet', async () => {
    routes['GET /api/me/alli'] = [
      { id: 7, kind: 'deposit', amount: '2500', balanceAfter: '3500', stars: null, txHash: '0xabc', createdAt: '2026-11-24T00:00:00.000Z' },
      { id: 6, kind: 'swap', amount: '1000', balanceAfter: '1000', stars: 40, createdAt: '2026-11-20T00:00:00.000Z' },
    ];
    expect(await allirunAccount.alliHistory!()).toEqual([
      { id: '7', kind: 'deposit', amount: '2500', balanceAfter: '3500', stars: null, txHash: '0xabc', createdAt: '2026-11-24T00:00:00.000Z' },
      { id: '6', kind: 'swap', amount: '1000', balanceAfter: '1000', stars: 40, txHash: null, createdAt: '2026-11-20T00:00:00.000Z' },
    ]);
    routes['GET /api/me/alli-wallet'] = { available: true, walletAddress: '0x8aBa', wallet: '123.5' };
    expect(await allirunAccount.alliOwnWallet!()).toEqual({ available: true, walletAddress: '0x8aBa', wallet: '123.5' });
  });

  it('reads the entitlement from the live account', async () => {
    const e = await allirunRun.getEntitlement();
    expect(e.runsLeft).toBe(7);
    expect(e.runsThisMonth).toBe(1);
    expect(e.membership.status).toBe('active');
    expect(e.membership.runsPerRenewal).toBe(30);
  });

  it('keeps a run the server never opened on the device, per account, and pays no stars for it', async () => {
    const startedAt = Date.now() - 60_000;
    const summary = await allirunRun.submitRun({
      id: 'run-1', startedAt, endedAt: Date.now(), track: [], distanceMetres: 0, movingSeconds: 0, steps: 90,
      stepSamples: [{ timestamp: startedAt + 30_000, steps: 40 }, { timestamp: startedAt + 60_000, steps: 90 }],
    });
    expect(summary.steps).toBe(90);
    expect(summary.reward.stars).toBe(0);
    expect(summary.reward.questPaid).toBe(false);
    expect(mockStore.get('alli.run.history:runner@example.com')).toHaveLength(1);
    expect(await allirunRun.getHistory()).toHaveLength(1);
    // Nothing about the run was sent: the live back end has nowhere to put it yet.
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('refuses what the live back end does not do, rather than faking it', async () => {
    await expect(allirunRun.exchangeStars(1, '0x0')).rejects.toThrow(/Coming soon/);
    await expect(allirunRun.upgradeShoe('silver', '2026-11-14')).rejects.toThrow(/Coming soon/);
  });

  it('shows the ALLI RUN team and earnings, and every other program as coming soon', async () => {
    const hub = await allirunReferrals.getHub();
    expect(hub.totalEarnedUsdt).toBe(5);
    expect(hub.programs.find((p) => p.program === 'run')).toMatchObject({ status: 'earning', teamSize: 2, code: 'runner' });
    expect(hub.programs.filter((p) => p.status === 'comingSoon').map((p) => p.program)).toEqual(['garden', 'market', 'card']);
  });

  it('draws the team by username, each member under the one they joined under', async () => {
    const team = await allirunReferrals.getDownline('run');
    expect(team.members).toEqual([
      expect.objectContaining({ id: 'm1', handle: 'mali', sponsorId: null, generation: 1, qualified: true }),
      expect.objectContaining({ id: 'm2', handle: 'New member', sponsorId: 'm1', generation: 2, qualified: false }),
    ]);
  });

  it('sends Google sign-in through the live server, with a valid invite only', () => {
    expect(googleSignInUrl('somchai')).toBe('/api/auth/google?ref=somchai');
    expect(googleSignInUrl('RUN-7KQ2XA')).toBe('/api/auth/google');
    expect(googleSignInUrl()).toBe('/api/auth/google');
  });

  it('the phone app’s Google URL carries its PKCE challenge, and the invite as before', () => {
    const cc = 'A'.repeat(43);
    expect(googleSignInUrl('somchai', cc)).toBe(`/api/auth/google?ref=somchai&app=1&cc=${cc}`);
    expect(googleSignInUrl(undefined, cc)).toBe(`/api/auth/google?app=1&cc=${cc}`);
  });

  it('phone app: takes the session token from the sign-in answer and uses it for the first call', async () => {
    routes['POST /api/auth/verify'] = { ok: true, created: true, needsUsername: true, needsPassword: true, token: 'phone-token' };
    const session = await allirunAuth.verifyCode('runner@example.com', '123456');
    expect(session.token).toBe('phone-token');
    expect(calls[1]).toMatchObject({ url: '/api/me', headers: { Authorization: 'Bearer phone-token' } });
  });

  it('phone app: password sign-in takes the token the same way', async () => {
    routes['POST /api/auth/start'] = { method: 'password' };
    routes['POST /api/auth/login'] = { ok: true, needsUsername: false, token: 'pw-token' };
    const session = await allirunAuth.loginWithPassword('runner@example.com', 'secret');
    expect('token' in session && session.token).toBe('pw-token');
  });

  it('web build: no token in the answer means the cookie is the session', async () => {
    const session = await allirunAuth.verifyCode('runner@example.com', '123456');
    expect(session.token).toBe('cookie');
  });

  it('swaps the one-time Google code and the verifier for a session', async () => {
    routes['POST /api/auth/app/exchange'] = { ok: true, token: 'g-token', needsUsername: true };
    const session = await exchangeGoogleCode('one-time', 'the-verifier');
    expect(calls[0]).toMatchObject({ url: '/api/auth/app/exchange', method: 'POST', body: { code: 'one-time', verifier: 'the-verifier' } });
    expect(calls[0]!.headers.Authorization).toBeUndefined();
    expect(calls[1]!.headers.Authorization).toBe('Bearer g-token');
    expect(session).toMatchObject({ token: 'g-token', needsUsername: true });
  });
});

describe('live adapter: member transfers', () => {
  it('reads the transfer switch and the per-currency limits off GET /api/me', async () => {
    routes['GET /api/me'] = {
      ...ME,
      transfers: { enabled: true, usdt: { min: '1', dailyLimit: '500' }, alli: { min: '1000', dailyLimit: '0' } },
    };
    expect((await allirunAccount.get()).transfers).toEqual({
      enabled: true,
      usdt: { min: '1', dailyLimit: '500' },
      alli: { min: '1000', dailyLimit: '0' },
    });
    // A back end from before member transfers sends none: the screen says they are not open.
    routes['GET /api/me'] = ME;
    expect((await allirunAccount.get()).transfers).toBeUndefined();
  });

  it('sends a member transfer with the attempt’s idempotency key and maps the answer', async () => {
    routes['POST /api/me/transfers'] = {
      id: 31,
      currency: 'ALLI',
      amount: '1500.000000000000000000',
      note: 'thanks',
      direction: 'out',
      counterpart: '@mali',
      toUsername: 'mali',
      createdAt: '2026-11-25T10:00:00.000Z',
      duplicate: false,
    };
    const r = await allirunAccount.sendTransfer(
      { to: '@mali', currency: 'ALLI', amount: '1500', note: 'thanks' },
      'attempt-key-1',
    );
    const call = calls.find((c) => c.url === '/api/me/transfers')!;
    expect(call.method).toBe('POST');
    expect(call.body).toEqual({ to: '@mali', currency: 'ALLI', amount: '1500', note: 'thanks' });
    expect(call.headers['Idempotency-Key']).toBe('attempt-key-1');
    expect(r).toEqual({
      id: '31',
      currency: 'ALLI',
      amount: '1500.000000000000000000',
      note: 'thanks',
      direction: 'out',
      counterpart: '@mali',
      toUsername: 'mali',
      createdAt: '2026-11-25T10:00:00.000Z',
      duplicate: false,
    });
  });

  it('asks the lookup endpoint whether an address is a member and passes the answer through', async () => {
    routes['GET /api/me/transfers/lookup?address=0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC'] = {
      member: true, self: false, suspended: false, username: 'mali',
    };
    const r = await allirunAccount.lookupTransferRecipient('0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC');
    const call = calls.find((c) => c.url.startsWith('/api/me/transfers/lookup'))!;
    expect(call.url).toBe('/api/me/transfers/lookup?address=0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC');
    expect(r).toEqual({ member: true, self: false, suspended: false, username: 'mali' });
  });

  it('leaves an absent note off the body and keeps the duplicate flag', async () => {
    routes['POST /api/me/transfers'] = {
      id: 32,
      currency: 'USDT',
      amount: '2',
      direction: 'out',
      counterpart: '0x8aBa00000000000000000000000000000000BaBa',
      toUsername: 'mali',
      createdAt: '2026-11-25T10:00:00.000Z',
      duplicate: true,
    };
    const r = await allirunAccount.sendTransfer({ to: 'mali', currency: 'USDT', amount: '2' }, 'attempt-key-2');
    expect(calls.find((c) => c.url === '/api/me/transfers')!.body).toEqual({ to: 'mali', currency: 'USDT', amount: '2' });
    expect(r).toMatchObject({ note: null, duplicate: true, toUsername: 'mali' });
  });

  it('lists member transfers for one currency, mapping the in and out rows', async () => {
    routes['GET /api/me/transfers?currency=USDT'] = [
      { id: 7, currency: 'USDT', amount: '5', note: 'coffee', direction: 'out', counterpart: '@mali', createdAt: '2026-11-25T10:00:00.000Z' },
      { id: 6, currency: 'USDT', amount: '10', note: null, direction: 'in', counterpart: '@somchai', createdAt: '2026-11-24T10:00:00.000Z' },
    ];
    expect(await allirunAccount.transfers('USDT')).toEqual([
      { id: '7', currency: 'USDT', amount: '5', note: 'coffee', direction: 'out', counterpart: '@mali', createdAt: '2026-11-25T10:00:00.000Z' },
      { id: '6', currency: 'USDT', amount: '10', note: null, direction: 'in', counterpart: '@somchai', createdAt: '2026-11-24T10:00:00.000Z' },
    ]);
    expect(calls.at(-1)!.url).toBe('/api/me/transfers?currency=USDT');
    routes['GET /api/me/transfers'] = [];
    expect(await allirunAccount.transfers()).toEqual([]);
    expect(calls.at(-1)!.url).toBe('/api/me/transfers');
  });
});
