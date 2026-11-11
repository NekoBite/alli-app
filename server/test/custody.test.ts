import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';

import { HDNodeWallet, Wallet, keccak256, toBeHex, toUtf8Bytes, zeroPadValue } from 'ethers';
import type { FastifyInstance } from 'fastify';

// Well-known test mnemonic (Hardhat/Anvil). Never use for real funds.
const TEST_XPUB = HDNodeWallet.fromPhrase('test test test test test test test test test test test junk', undefined, "m/44'/60'/0'")
  .neuter().extendedKey;
process.env.DEPOSIT_XPUB = TEST_XPUB;
process.env.USDT_TOKEN_ADDRESS = '0x55d398326f99059fF775485246999027B3197955';

const { pool, transaction } = await import('../src/db/pool.ts');
const { buildApp } = await import('../src/app.ts');
const { signInWithProvider } = await import('../src/auth/service.ts');
const { outbox } = await import('../src/auth/mailer.ts');
const { balanceOf, post } = await import('../src/custody/ledger.ts');
const { currentSettings, saveSettings } = await import('../src/custody/settings.ts');
const { approveWithdrawals, requestWithdrawal } = await import('../src/custody/withdrawals.ts');
const { processNextPayout } = await import('../src/custody/payouts.ts');
const { scanDeposits, TRANSFER_TOPIC } = await import('../src/custody/deposits.ts');
const { currentTreasury, setInitialTreasury } = await import('../src/custody/treasury.ts');
const { depositAddressFor, ensureDepositAddress } = await import('../src/custody/wallet.ts');
const { toUnits } = await import('../src/lib/money.ts');
const { createUser, setupDb } = await import('./helpers.ts');

let app: FastifyInstance;
before(async () => { app = await buildApp(); });
after(async () => { await app.close(); await pool.end(); });

const EXTERNAL = Wallet.createRandom().address;
const USDT_ADDRESS = process.env.USDT_TOKEN_ADDRESS!;

async function settings(patch: Record<string, unknown>) {
  const { config } = await currentSettings();
  await transaction((db) => saveSettings(db, { actor: null, config: { ...config, ...patch } }));
}

let n = 0;
async function newUser(balance = '100'): Promise<string> {
  const id = await createUser(`w${++n}@x.com`, 0);
  if (balance !== '0') await transaction((db) => post(db, { userId: id, amount: toUnits(balance), kind: 'adjustment' }));
  return id;
}

/** A signed-in account through the provider road, with an optional back-office role. */
async function session(name: string, role: 'super' | 'admin' | 'readonly' | null = null) {
  const s = await signInWithProvider({ provider: 'google', providerUserId: name, email: `${name}@x.io`, emailVerified: true, displayName: name });
  if (role) await pool.query('UPDATE users SET admin_role = $2 WHERE id = $1', [s.user.id, role]);
  return { id: s.user.id, email: `${name}@x.io`, headers: { authorization: `Bearer ${s.token}` } };
}

const bal = (id: string) => balanceOf(pool, id);
const statusOf = async (id: string) => (await pool.query('SELECT status FROM withdrawals WHERE id = $1', [id])).rows[0].status;

/** In-memory chain: records broadcasts, lets tests decide receipts and nonces. */
function fakeChain({ usdt = '1000', bnb = '1' } = {}) {
  type Signed = { to: string; amount: bigint; nonce: number; raw: string; hash: string };
  const chain = {
    address: Wallet.createRandom().address,
    usdt: toUnits(usdt), bnb: toUnits(bnb), head: 100,
    latestNonce: 0, pendingNonce: 0,
    signed: [] as Signed[], broadcasts: [] as string[],
    receipts: new Map<string, { status: number; blockNumber: number }>(),
    failBroadcast: null as string | null,
    receiptAppearsOnSecondLook: null as string | null,
    async getUsdtBalance() { return chain.usdt; },
    async getNativeBalance() { return chain.bnb; },
    async getBlockNumber() { return chain.head; },
    async getNonce(tag: 'latest' | 'pending') { return tag === 'latest' ? chain.latestNonce : chain.pendingNonce; },
    async signTransfer({ to, amount, nonce }: { to: string; amount: bigint; nonce: number }) {
      const raw = `0xraw-${chain.address}-${to}-${amount}-${nonce}`;
      const hash = keccak256(toUtf8Bytes(raw));
      chain.signed.push({ to, amount, nonce, raw, hash });
      return { raw, hash };
    },
    async broadcast(raw: string) {
      if (chain.failBroadcast) throw new Error(chain.failBroadcast);
      chain.broadcasts.push(raw);
      chain.pendingNonce = Math.max(chain.pendingNonce, chain.signed.find((s) => s.raw === raw)!.nonce + 1);
    },
    async getReceipt(hash: string) {
      if (chain.receiptAppearsOnSecondLook === hash) {
        chain.receiptAppearsOnSecondLook = null; // first look: nothing yet
        chain.receipts.set(hash, { status: 1, blockNumber: chain.head });
        return null;
      }
      return chain.receipts.get(hash) ?? null;
    },
    mine(hash: string, status = 1) {
      const s = chain.signed.find((x) => x.hash === hash)!;
      chain.receipts.set(hash, { status, blockNumber: chain.head });
      chain.latestNonce = Math.max(chain.latestNonce, s.nonce + 1);
      if (status === 1) chain.usdt -= s.amount;
    },
  };
  return chain;
}

async function ledgerMatchesBalances(): Promise<void> {
  const { rows } = await pool.query(
    `SELECT b.user_id FROM usdt_balances b
       LEFT JOIN (SELECT user_id, sum(amount) AS s FROM usdt_ledger GROUP BY user_id) l ON l.user_id = b.user_id
      WHERE b.available <> COALESCE(l.s, 0)`,
  );
  assert.deepEqual(rows, []);
}

describe('withdrawals and the payout worker', () => {
  let ops: Awaited<ReturnType<typeof session>>;
  beforeEach(async () => {
    await setupDb();
    outbox().length = 0;
    ops = await session('ops', 'admin');
    await pool.query(`UPDATE users SET admin_permissions = '["process_withdrawals","view_wallet"]' WHERE id = $1`, [ops.id]);
    await settings({ withdrawalsEnabled: true, minWithdrawal: '10', withdrawalFee: '1', dailyWithdrawalLimit: '1000', autoApproveBelow: '0' });
  });
  const opsActor = () => ({ id: ops.id, email: ops.email });

  it('holds the amount at once; the fee is kept and the net is what gets sent', async () => {
    const u = await newUser('100');
    const w = await requestWithdrawal({ userId: u, toAddress: EXTERNAL, amount: '40' });
    assert.equal(w.status, 'pending_review');
    assert.equal(w.netAmount, '39');
    assert.equal(await bal(u), '60');
  });

  it('enforces the rules: paused, minimum, balance, bad addresses, daily limit', async () => {
    const u = await newUser('2000');
    const req = (amount: string, toAddress: string = EXTERNAL) => requestWithdrawal({ userId: u, toAddress, amount });

    await settings({ withdrawalsEnabled: false });
    await assert.rejects(req('20'), /paused/);
    await settings({ withdrawalsEnabled: true });

    await assert.rejects(req('9.99'), /minimum/);
    await assert.rejects(req('20', 'not-an-address'), /valid/);
    await assert.rejects(req('20', '0x0000000000000000000000000000000000000000'), /valid/);
    await assert.rejects(req('20', USDT_ADDRESS), /token contract/);
    const own = await ensureDepositAddress(pool, u);
    assert.ok(own);
    await assert.rejects(req('20', own!), /deposit address/);
    await assert.rejects(req('20', own!.toLowerCase()), /deposit address/);

    await req('600');
    await assert.rejects(req('401'), /daily withdrawal limit/);
    await req('400');

    const poor = await newUser('15');
    await assert.rejects(requestWithdrawal({ userId: poor, toAddress: EXTERNAL, amount: '20' }), (e: { status?: number }) => e.status === 402);
    assert.equal(await bal(poor), '15');
  });

  it('cannot be overdrawn by concurrent requests', async () => {
    const u = await newUser('50');
    const r = await Promise.allSettled([1, 2, 3].map(() => requestWithdrawal({ userId: u, toAddress: EXTERNAL, amount: '30' })));
    assert.equal(r.filter((x) => x.status === 'fulfilled').length, 1);
    assert.equal(await bal(u), '20');
  });

  it('lets a member cancel while pending; an admin rejection refunds and emails the reason', async () => {
    const member = await session('member');
    await transaction((db) => post(db, { userId: member.id, amount: toUnits('100'), kind: 'adjustment' }));
    const req = await app.inject({
      method: 'POST', url: '/v1/account/withdrawals', headers: { ...member.headers, 'idempotency-key': 'w-1' },
      payload: { toAddress: EXTERNAL, amount: '30' },
    });
    assert.equal(req.statusCode, 200, req.body);
    const again = await app.inject({
      method: 'POST', url: '/v1/account/withdrawals', headers: { ...member.headers, 'idempotency-key': 'w-1' },
      payload: { toAddress: EXTERNAL, amount: '30' },
    });
    assert.equal(again.json().duplicate, true);
    assert.equal(await bal(member.id), '70');
    const c = await app.inject({ method: 'POST', url: `/v1/account/withdrawals/${req.json().id}/cancel`, headers: member.headers });
    assert.equal(c.statusCode, 200, c.body);
    assert.equal(await bal(member.id), '100');

    const b = await requestWithdrawal({ userId: member.id, toAddress: EXTERNAL, amount: '30' });
    const r = await app.inject({ method: 'POST', url: `/v1/admin/withdrawals/${b.id}/reject`, headers: ops.headers, payload: { reason: 'Please verify your account' } });
    assert.equal(r.statusCode, 200, r.body);
    assert.equal(await bal(member.id), '100');
    assert.ok(outbox().some((m) => m.to === member.email && /Please verify your account/.test(m.text)));
    const mine = (await app.inject({ url: '/v1/account/withdrawals', headers: member.headers })).json();
    assert.equal(mine[0].reason, 'Please verify your account');

    const twice = await app.inject({ method: 'POST', url: `/v1/admin/withdrawals/${b.id}/reject`, headers: ops.headers, payload: { reason: 'x' } });
    assert.equal(twice.statusCode, 400);
    assert.equal(await bal(member.id), '100');
  });

  it('is approved by admins with the permission, never by members', async () => {
    const member = await session('m2');
    await transaction((db) => post(db, { userId: member.id, amount: toUnits('100'), kind: 'adjustment' }));
    const w = await requestWithdrawal({ userId: member.id, toAddress: EXTERNAL, amount: '20' });
    const r = await app.inject({ method: 'POST', url: '/v1/admin/withdrawals/approve', headers: member.headers, payload: { ids: [w.id] } });
    assert.equal(r.statusCode, 403);
    const plainAdmin = await session('plainadmin', 'admin');
    assert.equal((await app.inject({ method: 'POST', url: '/v1/admin/withdrawals/approve', headers: plainAdmin.headers, payload: { ids: [w.id] } })).statusCode, 403);
    const ok = await app.inject({ method: 'POST', url: '/v1/admin/withdrawals/approve', headers: ops.headers, payload: { ids: [w.id] } });
    assert.deepEqual(ok.json(), { approved: 1, requested: 1 });
    assert.equal(await statusOf(w.id), 'approved');
    const queue = (await app.inject({ url: '/v1/admin/withdrawals?status=approved', headers: ops.headers })).json();
    assert.equal(queue.rows[0].id, w.id);
  });

  it('auto-approves only at or below the threshold', async () => {
    await settings({ autoApproveBelow: '50' });
    const u = await newUser('200');
    assert.equal((await requestWithdrawal({ userId: u, toAddress: EXTERNAL, amount: '50' })).status, 'approved');
    assert.equal((await requestWithdrawal({ userId: u, toAddress: EXTERNAL, amount: '50.01' })).status, 'pending_review');
  });

  it('pays out: signs, saves before broadcasting, confirms, and emails the member', async () => {
    const chain = fakeChain();
    const u = await newUser('100');
    const w = await requestWithdrawal({ userId: u, toAddress: EXTERNAL, amount: '25' });
    assert.equal((await processNextPayout(chain)).action, 'idle', 'pending_review is never paid');

    await approveWithdrawals(opsActor(), [w.id]);
    const r = await processNextPayout(chain);
    assert.equal(r.action, 'broadcast');
    assert.equal(chain.signed.length, 1);
    assert.equal(chain.signed[0]!.to, EXTERNAL);
    assert.equal(chain.signed[0]!.amount, toUnits('24'), 'net of the 1 USDT fee');
    assert.equal(await statusOf(w.id), 'sending');

    assert.equal((await processNextPayout(chain)).action, 'waiting');
    chain.mine(chain.signed[0]!.hash);
    assert.equal((await processNextPayout(chain, { confirmations: 3 })).action, 'confirming');
    chain.head += 2;
    assert.equal((await processNextPayout(chain, { confirmations: 3 })).action, 'sent');
    assert.equal(await statusOf(w.id), 'sent');
    assert.equal(chain.signed.length, 1, 'signed exactly once');
    assert.ok(outbox().some((m) => /withdrawal was sent/.test(m.subject) && m.text.includes(chain.signed[0]!.hash)));
    assert.equal(await bal(u), '75');
  });

  it('after a crash between saving and broadcasting, re-sends the same signed tx, never a new one', async () => {
    const chain = fakeChain();
    const u = await newUser('100');
    const w = await requestWithdrawal({ userId: u, toAddress: EXTERNAL, amount: '30' });
    await approveWithdrawals(opsActor(), [w.id]);

    chain.failBroadcast = 'connection reset';
    assert.equal((await processNextPayout(chain)).action, 'broadcast_error');
    assert.equal(await statusOf(w.id), 'sending');

    chain.failBroadcast = null;
    assert.equal((await processNextPayout(chain)).action, 'waiting');
    assert.equal(chain.signed.length, 1, 'no second signature');
    assert.deepEqual(chain.broadcasts, [chain.signed[0]!.raw]);
    chain.mine(chain.signed[0]!.hash);
    chain.head += 5;
    assert.equal((await processNextPayout(chain)).action, 'sent');
  });

  it('sends one at a time', async () => {
    const chain = fakeChain();
    const u = await newUser('100');
    const a = await requestWithdrawal({ userId: u, toAddress: EXTERNAL, amount: '20' });
    const b = await requestWithdrawal({ userId: u, toAddress: EXTERNAL, amount: '20' });
    await approveWithdrawals(opsActor(), [a.id, b.id]);
    await processNextPayout(chain);
    await processNextPayout(chain);
    assert.equal(chain.signed.length, 1);
    chain.mine(chain.signed[0]!.hash);
    chain.head += 5;
    await processNextPayout(chain);
    await processNextPayout(chain);
    assert.equal(chain.signed.length, 2);
    assert.equal(chain.signed[1]!.nonce, 1);
  });

  it('refunds a transaction that reverts on chain', async () => {
    const chain = fakeChain();
    const u = await newUser('100');
    const w = await requestWithdrawal({ userId: u, toAddress: EXTERNAL, amount: '30' });
    await approveWithdrawals(opsActor(), [w.id]);
    await processNextPayout(chain);
    chain.mine(chain.signed[0]!.hash, 0);
    assert.equal((await processNextPayout(chain)).action, 'failed');
    assert.equal(await statusOf(w.id), 'failed');
    assert.equal(await bal(u), '100');
  });

  it('refunds a dropped transaction, but never one that was mined meanwhile', async () => {
    const chain = fakeChain();
    const u = await newUser('100');
    const w = await requestWithdrawal({ userId: u, toAddress: EXTERNAL, amount: '30' });
    await approveWithdrawals(opsActor(), [w.id]);
    await processNextPayout(chain);

    chain.latestNonce = 1;
    chain.receiptAppearsOnSecondLook = chain.signed[0]!.hash;
    assert.equal((await processNextPayout(chain)).action, 'recheck');
    assert.equal(await statusOf(w.id), 'sending');
    assert.equal(await bal(u), '70', 'not refunded');
    chain.head += 5;
    assert.equal((await processNextPayout(chain)).action, 'sent');

    const w2 = await requestWithdrawal({ userId: u, toAddress: EXTERNAL, amount: '30' });
    await approveWithdrawals(opsActor(), [w2.id]);
    await processNextPayout(chain);
    chain.latestNonce = 5;
    assert.equal((await processNextPayout(chain)).action, 'dropped');
    assert.equal(await statusOf(w2.id), 'failed');
    assert.equal(await bal(u), '70');
  });

  it('waits and reports when the payout wallet is short of USDT or gas', async () => {
    const chain = fakeChain({ usdt: '10' });
    const u = await newUser('100');
    const w = await requestWithdrawal({ userId: u, toAddress: EXTERNAL, amount: '30' });
    await approveWithdrawals(opsActor(), [w.id]);
    const r = await processNextPayout(chain);
    assert.equal(r.action, 'insufficient');
    assert.match(r.message!, /more USDT/);
    chain.usdt = toUnits('100');
    chain.bnb = 0n;
    assert.match((await processNextPayout(chain)).message!, /BNB for gas/);
    assert.equal(chain.signed.length, 0);

    const s = (await app.inject({ url: '/v1/admin/wallet', headers: ops.headers })).json();
    assert.match(String(s.payout.message), /BNB for gas/);
    assert.equal(s.queue.approvedCount, 1);
  });

  it('never sends an approved withdrawal that was rejected before signing', async () => {
    const chain = fakeChain();
    const u = await newUser('100');
    const w = await requestWithdrawal({ userId: u, toAddress: EXTERNAL, amount: '30' });
    await approveWithdrawals(opsActor(), [w.id]);
    await app.inject({ method: 'POST', url: `/v1/admin/withdrawals/${w.id}/reject`, headers: ops.headers, payload: { reason: 'fraud check' } });
    assert.equal((await processNextPayout(chain)).action, 'idle');
    assert.equal(chain.signed.length, 0);
    await ledgerMatchesBalances();
  });
});

describe('deposit addresses and the deposit watcher', () => {
  beforeEach(setupDb);

  it('derives a distinct, reproducible address per account from the xpub, and refuses an xprv', async () => {
    const a = await createUser('a@x.com', 0);
    const b = await createUser('b@x.com', 0);
    const addrA = await ensureDepositAddress(pool, a);
    assert.equal(await ensureDepositAddress(pool, a), addrA, 'stable');
    assert.notEqual(await ensureDepositAddress(pool, b), addrA);
    const { rows } = await pool.query('SELECT hd_index::int AS i FROM users WHERE id = $1', [a]);
    assert.equal(addrA, depositAddressFor(TEST_XPUB, rows[0].i));
    // The same address the offline seed derives at m/44'/60'/0'/0/<index>.
    const seed = HDNodeWallet.fromPhrase('test test test test test test test test test test test junk', undefined, `m/44'/60'/0'/0/${rows[0].i}`);
    assert.equal(seed.address, addrA);
    const xprv = HDNodeWallet.fromPhrase('test test test test test test test test test test test junk', undefined, "m/44'/60'/0'").extendedKey;
    assert.throws(() => depositAddressFor(xprv, 1), /PUBLIC key/);
  });

  it('credits USDT transfers to member addresses exactly once, after confirmations', async () => {
    const userId = await createUser('dep@x.com', 0);
    const address = (await ensureDepositAddress(pool, userId))!;
    const stranger = Wallet.createRandom().address;
    const sender = Wallet.createRandom().address;
    const mkLog = (to: string, amount: bigint, txHash: string, index: number, blockNumber: number) => ({
      transactionHash: txHash, index, blockNumber,
      topics: [TRANSFER_TOPIC, zeroPadValue(sender, 32), zeroPadValue(to, 32)],
      data: toBeHex(amount, 32),
    });
    const logs = [
      mkLog(address.toLowerCase(), 30n * 10n ** 18n, `0x${'a'.repeat(64)}`, 0, 105),
      mkLog(stranger.toLowerCase(), 99n * 10n ** 18n, `0x${'b'.repeat(64)}`, 1, 105),
    ];
    let head = 120;
    const provider = {
      async getBlockNumber() { return head; },
      async getLogs(f: { fromBlock: number; toBlock: number; topics: (string | string[] | null)[] }) {
        const wanted = new Set((f.topics[2] as string[]).map((x) => x.toLowerCase()));
        return logs.filter((l) => l.blockNumber >= f.fromBlock && l.blockNumber <= f.toBlock && wanted.has(l.topics[2]!.toLowerCase()));
      },
    };
    const chain = { usdtAddress: USDT_ADDRESS, confirmations: 10, startBlock: 100, blockChunk: 3 };
    const quiet = { info: () => {} };

    const r1 = await scanDeposits(provider, chain, quiet);
    assert.deepEqual([r1!.from, r1!.to, r1!.credited], [100, 110, 1]);
    assert.equal(await bal(userId), '30');

    // Re-scanning (a crash before the cursor saved) must not double-credit.
    await pool.query(`UPDATE worker_state SET value = '99' WHERE name = 'deposits.last_block'`);
    assert.equal((await scanDeposits(provider, chain, quiet))!.credited, 0);
    assert.equal(await bal(userId), '30');

    assert.equal(await scanDeposits(provider, chain, quiet), null, 'nothing new until more blocks confirm');
    head = 125;
    assert.equal((await scanDeposits(provider, chain, quiet))!.from, 111);
    await ledgerMatchesBalances();
  });
});

describe('treasury', () => {
  beforeEach(async () => { await setupDb(); outbox().length = 0; });

  it("needs the new wallet's signature, then waits before taking effect, and can be cancelled", async () => {
    await setInitialTreasury('0x000000000000000000000000000000000000dEaD');
    await assert.rejects(setInitialTreasury(Wallet.createRandom().address), /already set/);
    await pool.query(`UPDATE treasury_changes SET effective_at = now() - interval '7 days'`);
    const sa = await session('root', 'super');
    const call = (url: string, payload?: object) => app.inject({ method: 'POST', url, headers: sa.headers, payload });
    const newWallet = Wallet.createRandom();

    const ch = (await call('/v1/admin/treasury/challenge', { address: newWallet.address })).json();
    assert.match(ch.message, new RegExp(newWallet.address));
    const wrong = await call('/v1/admin/treasury/change', { nonce: ch.nonce, signature: await Wallet.createRandom().signMessage(ch.message) });
    assert.equal(wrong.statusCode, 400);

    const sig = await newWallet.signMessage(ch.message);
    const r = await call('/v1/admin/treasury/change', { nonce: ch.nonce, signature: sig });
    assert.equal(r.statusCode, 200, r.body);
    assert.equal((await currentTreasury())!.address, '0x000000000000000000000000000000000000dEaD', 'old address during the wait');
    assert.ok(outbox().some((m) => m.to === sa.email && /treasury address change requested/.test(m.subject)));
    assert.equal((await call('/v1/admin/treasury/change', { nonce: ch.nonce, signature: sig })).statusCode, 400, 'nonce is single-use');

    await pool.query(`UPDATE treasury_changes SET effective_at = now() - interval '1 minute' WHERE id = $1`, [r.json().id]);
    assert.equal((await currentTreasury())!.address, newWallet.address);

    // A second change, cancelled during the wait, never applies.
    const w2 = Wallet.createRandom();
    const ch2 = (await call('/v1/admin/treasury/challenge', { address: w2.address })).json();
    const r2 = await call('/v1/admin/treasury/change', { nonce: ch2.nonce, signature: await w2.signMessage(ch2.message) });
    assert.equal((await call(`/v1/admin/treasury/${r2.json().id}/cancel`)).statusCode, 200);
    await pool.query(`UPDATE treasury_changes SET effective_at = now() - interval '1 minute' WHERE id = $1`, [r2.json().id]);
    assert.equal((await currentTreasury())!.address, newWallet.address);
  });

  it('refuses a stale session and anyone below super admin', async () => {
    const sa = await session('root2', 'super');
    await pool.query(`UPDATE sessions SET created_at = now() - interval '2 hours' WHERE user_id = $1`, [sa.id]);
    const w = Wallet.createRandom();
    const ch = (await app.inject({ method: 'POST', url: '/v1/admin/treasury/challenge', headers: sa.headers, payload: { address: w.address } })).json();
    const r = await app.inject({
      method: 'POST', url: '/v1/admin/treasury/change', headers: sa.headers, payload: { nonce: ch.nonce, signature: await w.signMessage(ch.message) },
    });
    assert.equal(r.statusCode, 403);
    assert.equal(r.json().code, 'recent_signin_required');

    const mid = await session('mid', 'admin');
    await pool.query(`UPDATE users SET admin_permissions = '["view_wallet","edit_settings"]' WHERE id = $1`, [mid.id]);
    const denied = await app.inject({ method: 'POST', url: '/v1/admin/treasury/challenge', headers: mid.headers, payload: { address: w.address } });
    assert.equal(denied.statusCode, 403);
  });
});
