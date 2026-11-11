import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';

import { Wallet } from 'ethers';

// Chain payments on, so a membership paid through PaymentRouter can be checked against a balance one.
const quoteKey = Wallet.createRandom();
process.env.PAYMENT_ROUTER_ADDRESS = '0x000000000000000000000000000000000000a11e';
process.env.QUOTE_SIGNER_PRIVATE_KEY = quoteKey.privateKey;
process.env.USDT_TOKEN_ADDRESS = '0x55d398326f99059fF775485246999027B3197955';
process.env.ALLI_TOKEN_ADDRESS = '0x00000000000000000000000000000000000a1111';

const { pool, transaction } = await import('../src/db/pool.ts');
const { buyExtraRuns, buyMembership } = await import('../src/custody/purchases.ts');
const { currentSettings, saveSettings, validateSettings } = await import('../src/custody/settings.ts');
const { balanceOf, post } = await import('../src/custody/ledger.ts');
const { entitlement } = await import('../src/credits/service.ts');
const { confirmPayment, createIntent } = await import('../src/payments/service.ts');
const { toUnits } = await import('../src/lib/money.ts');
const { createUser, setupDb } = await import('./helpers.ts');

after(async () => pool.end());

/**
 * The ALLI RUN commission model, checked against the same scenarios as the live system's own tests
 * (ALLIAPP-Current test/purchase.test.js and test/extra-runs.test.js).
 */

async function patch(p: Record<string, unknown>) {
  const { config } = await currentSettings();
  await transaction((db) => saveSettings(db, { actor: null, config: { ...config, ...p } }));
}

const PERCENT_10_5_3_2 = [
  { type: 'percent', value: '10' }, { type: 'percent', value: '5' },
  { type: 'percent', value: '3' }, { type: 'percent', value: '2' },
];

type MakeMember = { email: string; username?: string; sponsorId?: string | null; balance?: string; activeDays?: number | null };

/** A member, placed in the ALLI RUN tree under `sponsorId`, with a balance and (optionally) a membership. */
async function makeMember({ email, username, sponsorId = null, balance = '0', activeDays = null }: MakeMember): Promise<string> {
  const id = await createUser(email, 0);
  if (username) await pool.query('UPDATE users SET username = $2 WHERE id = $1', [id, username]);
  if (sponsorId) await pool.query(`INSERT INTO sponsorships (user_id, program, sponsor_id) VALUES ($1, 'run', $2)`, [id, sponsorId]);
  if (activeDays !== null) {
    await pool.query(`INSERT INTO memberships (user_id, active_until) VALUES ($1, now() + ($2 || ' days')::interval)`, [id, String(activeDays)]);
  }
  if (balance !== '0') await transaction((db) => post(db, { userId: id, amount: toUnits(balance), kind: 'adjustment' }));
  return id;
}

/** g5 ← g4 ← g3 ← g2 ← g1 ← buyer. */
async function chain(prefix: string, { inactive = [] as string[] } = {}) {
  const ids: Record<string, string> = {};
  let sponsor: string | null = null;
  for (const name of ['g5', 'g4', 'g3', 'g2', 'g1']) {
    ids[name] = await makeMember({
      email: `${prefix}${name}@x.com`, username: `${prefix}${name}`, sponsorId: sponsor, activeDays: inactive.includes(name) ? -1 : 30,
    });
    sponsor = ids[name]!;
  }
  ids.buyer = await makeMember({ email: `${prefix}buyer@x.com`, username: `${prefix}buyer`, sponsorId: sponsor, balance: '30' });
  return ids;
}

const bal = (id: string) => balanceOf(pool, id);
const creditsOf = async (id: string) => (await entitlement(pool, id)).runsLeft;

async function ledgerMatchesBalances(): Promise<void> {
  const { rows } = await pool.query(
    `SELECT b.user_id FROM usdt_balances b
       LEFT JOIN (SELECT user_id, sum(amount) AS s FROM usdt_ledger GROUP BY user_id) l ON l.user_id = b.user_id
      WHERE b.available <> COALESCE(l.s, 0)`,
  );
  assert.deepEqual(rows, []);
}

describe('ALLI RUN commission on memberships', () => {
  beforeEach(async () => {
    await setupDb();
    // 10% / 5% / 3% / 2% of 25 USDT = 2.5 / 1.25 / 0.75 / 0.5
    await patch({ commissionLevels: PERCENT_10_5_3_2, runCyclesPerMembership: 1 });
  });

  it('pays 4 generations instantly, stops at gen 4, and debits the buyer', async () => {
    const ids = await chain('a');
    const r = await buyMembership(ids.buyer!);
    assert.ok(!('duplicate' in r));
    assert.deepEqual(r.commissions.map((c) => [c.generation, c.amount]), [[1, '2.5'], [2, '1.25'], [3, '0.75'], [4, '0.5']]);
    assert.equal(await bal(ids.buyer!), '5');
    assert.equal(await bal(ids.g1!), '2.5');
    assert.equal(await bal(ids.g4!), '0.5');
    assert.equal(await bal(ids.g5!), '0', 'gen 5 earns nothing');
    assert.equal(await creditsOf(ids.buyer!), 1);
    const e = await entitlement(pool, ids.buyer!);
    assert.ok(e.membership.activeUntil! > Date.now() + 29 * 86_400_000);

    // Booked in the commission ledger with the rule that paid, credited, as ALLI RUN USDT.
    const { rows } = await pool.query(
      `SELECT generation, beneficiary_id, rule, credited, program, symbol, amount::text, rolled_up_from
         FROM commissions WHERE buyer_id = $1 ORDER BY generation`,
      [ids.buyer],
    );
    assert.deepEqual(rows.map((x) => [x.generation, x.rule, x.credited, x.program, x.symbol, x.rolled_up_from]), [
      [1, 'percent:10', true, 'run', 'USDT', null], [2, 'percent:5', true, 'run', 'USDT', null],
      [3, 'percent:3', true, 'run', 'USDT', null], [4, 'percent:2', true, 'run', 'USDT', null],
    ]);
    assert.equal(BigInt(rows[0].amount), toUnits('2.5'));
    const { rows: p } = await pool.query('SELECT commission_total::text FROM purchases WHERE id = $1', [r.purchaseId]);
    assert.equal(Number(p[0].commission_total), 5);
    await ledgerMatchesBalances();
  });

  it('skips a lapsed sponsor and does not pass their share up (no roll-up, no treasury row)', async () => {
    const ids = await chain('b', { inactive: ['g2'] });
    const r = await buyMembership(ids.buyer!);
    assert.ok(!('duplicate' in r));
    assert.deepEqual(r.commissions.map((c) => c.generation), [1, 3, 4]);
    assert.equal(await bal(ids.g2!), '0');
    assert.equal(await bal(ids.g3!), '0.75', 'g3 gets only its own share');
    assert.equal(await bal(ids.g5!), '0');
    const { rows } = await pool.query('SELECT count(*)::int AS n FROM commissions WHERE buyer_id = $1', [ids.buyer]);
    assert.equal(rows[0].n, 3);
  });

  it('pays a lapsed sponsor when requireActiveMembership is off', async () => {
    await patch({ requireActiveMembership: false });
    const ids = await chain('c', { inactive: ['g1', 'g2', 'g3', 'g4'] });
    const r = await buyMembership(ids.buyer!);
    assert.ok(!('duplicate' in r));
    assert.deepEqual(r.commissions.map((c) => c.generation), [1, 2, 3, 4]);
  });

  it('a short tree pays only the sponsors that exist', async () => {
    const s = await makeMember({ email: 's@x.com', activeDays: 30 });
    const b = await makeMember({ email: 'b@x.com', sponsorId: s, balance: '25' });
    const r = await buyMembership(b);
    assert.ok(!('duplicate' in r));
    assert.deepEqual(r.commissions.map((c) => [c.generation, c.amount]), [[1, '2.5']]);
    assert.equal(await bal(b), '0');
  });

  it('fixed levels pay their USDT amount', async () => {
    await patch({ commissionLevels: [{ type: 'fixed', value: '5' }, { type: 'percent', value: '20' }] });
    const s2 = await makeMember({ email: 's2@x.com', activeDays: 30 });
    const s1 = await makeMember({ email: 's1@x.com', sponsorId: s2, activeDays: 30 });
    const b = await makeMember({ email: 'b@x.com', sponsorId: s1, balance: '25' });
    const r = await buyMembership(b);
    assert.ok(!('duplicate' in r));
    assert.deepEqual(r.commissions.map((c) => [c.generation, c.amount]), [[1, '5'], [2, '5']]);
  });

  it('stacks membership time and run credits on renewal', async () => {
    await patch({ runCyclesPerMembership: 30 });
    const b = await makeMember({ email: 'r@x.com', balance: '50' });
    await buyMembership(b);
    await buyMembership(b);
    assert.equal(await creditsOf(b), 60);
    assert.ok((await entitlement(pool, b)).membership.activeUntil! > Date.now() + 59 * 86_400_000);
  });

  it('changes nothing on an insufficient balance', async () => {
    const sponsor = await makeMember({ email: 'd-s@x.com', activeDays: 30 });
    const poor = await makeMember({ email: 'd-p@x.com', sponsorId: sponsor, balance: '24.99' });
    await assert.rejects(buyMembership(poor), (e: { status?: number }) => e.status === 402);
    assert.equal(await bal(poor), '24.99');
    assert.equal(await bal(sponsor), '0');
    const { rows } = await pool.query('SELECT count(*)::int AS n FROM purchases WHERE user_id = $1', [poor]);
    assert.equal(rows[0].n, 0);
    assert.equal((await entitlement(pool, poor)).membership.status, 'none');
  });

  it('cannot overspend under concurrent purchases', async () => {
    const buyer = await makeMember({ email: 'e@x.com', balance: '30' });
    const results = await Promise.allSettled([1, 2, 3].map(() => buyMembership(buyer)));
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(await bal(buyer), '5');
  });

  it('buys only once for the same idempotency key', async () => {
    const buyer = await makeMember({ email: 'f@x.com', balance: '100' });
    const a = await buyMembership(buyer, { idempotencyKey: 'k1' });
    const b = await buyMembership(buyer, { idempotencyKey: 'k1' });
    assert.ok('duplicate' in b && b.duplicate);
    assert.equal(b.purchaseId, a.purchaseId);
    assert.equal(await bal(buyer), '75');
  });

  it('a past purchase keeps the rule it used after the rates change', async () => {
    const sponsor = await makeMember({ email: 'g-s@x.com', activeDays: 30 });
    const first = await makeMember({ email: 'g-1@x.com', sponsorId: sponsor, balance: '25' });
    await buyMembership(first);
    await patch({ commissionLevels: [{ type: 'fixed', value: '5' }] });
    const second = await makeMember({ email: 'g-2@x.com', sponsorId: sponsor, balance: '25' });
    const r = await buyMembership(second);
    assert.ok(!('duplicate' in r));
    assert.deepEqual(r.commissions.map((c) => c.amount), ['5']);
    const { rows } = await pool.query('SELECT rule FROM commissions WHERE buyer_id = $1', [first]);
    assert.equal(rows[0].rule, 'percent:10');
    assert.equal(await bal(sponsor), '7.5');
  });

  it('refuses settings that would pay out more than the price', () => {
    const base = { membershipPrice: '25', membershipDays: 30, runCyclesPerMembership: 1 };
    assert.throws(() => validateSettings({ ...base, commissionLevels: [{ type: 'percent', value: '60' }, { type: 'percent', value: '41' }] }), /exceeds/);
    assert.throws(() => validateSettings({ ...base, commissionLevels: [{ type: 'fixed', value: '20' }, { type: 'fixed', value: '5.01' }] }), /exceeds/);
    assert.throws(() => validateSettings({ ...base, commissionLevels: [{ type: 'percent', value: '-1' }] }), /negative/);
    assert.throws(() => validateSettings({ ...base, membershipPrice: '0', commissionLevels: [] }), /greater than 0/);
    assert.throws(() => validateSettings({ ...base, commissionLevels: [], minWithdrawal: '1', withdrawalFee: '1' }), /smaller than minWithdrawal/);
    const ok = validateSettings({ ...base, commissionLevels: [{ type: 'fixed', value: '5' }, { type: 'percent', value: '20' }] });
    assert.equal(ok.commissionLevels.length, 2);
  });

  it('a membership paid on chain pays the same commission as one paid from the balance, in USDT or ALLI', async () => {
    const s = await makeMember({ email: 'chain-s@x.com', activeDays: 30 });
    const wallet = '0x7a3f9c21b4e8d05f6c1a8b2d3e4f5a6b7c8d9e01';
    for (const currency of ['USDT', 'ALLI'] as const) {
      const b = await makeMember({ email: `chain-${currency}@x.com`, sponsorId: s });
      await pool.query('UPDATE users SET wallet_address = $2 WHERE id = $1', [b, wallet]);
      const intent = await createIntent(b, { kind: 'membership', currency });
      const event = { id: intent.id, payer: intent.payer, token: intent.token, amount: BigInt(intent.amount), txHash: `0x${currency}` };
      assert.equal(await confirmPayment(event), 'fulfilled');
      assert.equal(await confirmPayment(event), 'duplicate');
      const { rows } = await pool.query('SELECT amount::text, rule FROM commissions WHERE intent_id = $1', [intent.id]);
      assert.deepEqual(rows.map((x) => [BigInt(x.amount), x.rule]), [[toUnits('2.5'), 'percent:10']]);
      const { rows: p } = await pool.query('SELECT source, paid_symbol, price::text FROM purchases WHERE intent_id = $1', [intent.id]);
      assert.deepEqual([p[0].source, p[0].paid_symbol, Number(p[0].price)], ['chain', currency, 25]);
    }
    assert.equal(await bal(s), '5');
    await ledgerMatchesBalances();
  });
});

describe('ALLI RUN commission on extra runs', () => {
  beforeEach(setupDb);

  it('starts from the live defaults: 30 runs per membership, extra runs on sale, commission rates at 0', async () => {
    const { config } = await currentSettings();
    assert.equal(config.runCyclesPerMembership, 30);
    assert.equal(config.extraRunPrice, '0.8333333');
    assert.equal(config.extraRunMaxPerMonth, 300);
    assert.equal(config.extraRunCommission, true);
    assert.deepEqual(config.commissionLevels.map((l) => l.value), ['0', '0', '0', '0']);
    const u = await makeMember({ email: 'm30@x.com', balance: '25' });
    await buyMembership(u);
    assert.equal(await creditsOf(u), 30);
  });

  it('is priced per run, needs an active membership, pays percent levels only, and is capped per month', async () => {
    await patch({ extraRunMaxPerMonth: 50, commissionLevels: [{ type: 'percent', value: '20' }, { type: 'fixed', value: '2' }] });
    const s2 = await makeMember({ email: 'xs2@x.com', activeDays: 30 });
    const s1 = await makeMember({ email: 'xs1@x.com', sponsorId: s2, activeDays: 30 });
    const u = await makeMember({ email: 'xb@x.com', sponsorId: s1, balance: '100' });

    await assert.rejects(buyExtraRuns(u, 3), /active membership/);
    await pool.query(`INSERT INTO memberships (user_id, active_until) VALUES ($1, now() + interval '30 days')`, [u]);

    const r = await buyExtraRuns(u, 30);
    assert.ok(!('duplicate' in r));
    assert.equal(r.price, '24.999999');
    assert.equal(await creditsOf(u), 30);
    assert.equal(await bal(u), '75.000001');
    // The percent level pays (20% of 24.999999); the fixed 2 USDT level is skipped on extra runs.
    assert.deepEqual(r.commissions.map((c) => [c.generation, c.amount]), [[1, '4.9999998']]);
    assert.equal(await bal(s2), '0');

    await assert.rejects(buyExtraRuns(u, 21), /up to 50 .* \(20 left this month\)/);
    await buyExtraRuns(u, 20);
    await assert.rejects(buyExtraRuns(u, 1), /0 left/);
    await assert.rejects(buyExtraRuns(u, 0), /whole number/);
    await assert.rejects(buyExtraRuns(u, 1.5), /whole number/);
    assert.equal((await entitlement(pool, u)).extraRunsBoughtThisMonth, 50);
  });

  it('is off when the price is 0; commission can be switched off; the balance must cover it', async () => {
    const u = await makeMember({ email: 'xo@x.com', balance: '1', activeDays: 30 });
    await patch({ extraRunPrice: '0' });
    await assert.rejects(buyExtraRuns(u, 1), /not on sale/);
    await patch({ extraRunPrice: '0.8333333', extraRunCommission: false, commissionLevels: PERCENT_10_5_3_2 });
    await assert.rejects(buyExtraRuns(u, 2), (e: { status?: number }) => e.status === 402);
    const s = await makeMember({ email: 'xo-s@x.com', activeDays: 30 });
    const v = await makeMember({ email: 'xo-b@x.com', sponsorId: s, balance: '5', activeDays: 30 });
    const r = await buyExtraRuns(v, 1);
    assert.ok(!('duplicate' in r));
    assert.deepEqual(r.commissions, []);
  });

  it('extra runs paid on chain count toward the cap and pay the percent levels', async () => {
    await patch({ commissionLevels: [{ type: 'percent', value: '10' }, { type: 'fixed', value: '1' }] });
    const s = await makeMember({ email: 'cs@x.com', activeDays: 30 });
    const b = await makeMember({ email: 'cb@x.com', sponsorId: s, activeDays: 30 });
    await pool.query(`UPDATE users SET wallet_address = '0x7a3f9c21b4e8d05f6c1a8b2d3e4f5a6b7c8d9e01' WHERE id = $1`, [b]);
    const intent = await createIntent(b, { kind: 'runs', runs: 30, currency: 'USDT' });
    assert.equal(BigInt(intent.amount), toUnits('24.999999'));
    await confirmPayment({ id: intent.id, payer: intent.payer, token: intent.token, amount: BigInt(intent.amount), txHash: '0xr' });
    assert.equal(await bal(s), '2.4999999');
    assert.equal((await entitlement(pool, b)).extraRunsBoughtThisMonth, 30);
    assert.equal(await creditsOf(b), 30);
  });

  it('keeps balances exact for amounts floating point cannot represent', async () => {
    const u = await makeMember({ email: 'exact@x.com' });
    await transaction(async (db) => {
      for (const a of ['0.1', '0.2', '200', '0.000000000000000001']) await post(db, { userId: u, amount: toUnits(a), kind: 'adjustment' });
      for (const a of ['50.01', '0.3']) await post(db, { userId: u, amount: -toUnits(a), kind: 'adjustment' });
    });
    assert.equal(await bal(u), '149.990000000000000001');
    await transaction((db) => post(db, { userId: u, amount: -toUnits('149.990000000000000001'), kind: 'adjustment' }));
    assert.equal(await bal(u), '0');
    await assert.rejects(transaction((db) => post(db, { userId: u, amount: -1n, kind: 'adjustment' })), (e: { status?: number }) => e.status === 402);
    await ledgerMatchesBalances();
  });
});
