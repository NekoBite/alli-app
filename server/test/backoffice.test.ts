import assert from 'node:assert/strict';
import { after, afterEach, beforeEach, describe, it } from 'node:test';

import type { FastifyInstance } from 'fastify';

const { pool, transaction } = await import('../src/db/pool.ts');
const { buildApp } = await import('../src/app.ts');
const { signInWithProvider } = await import('../src/auth/service.ts');
const { buyExtraRuns, buyMembership } = await import('../src/custody/purchases.ts');
const { post } = await import('../src/custody/ledger.ts');
const { toUnits } = await import('../src/lib/money.ts');
const { createUser, setupDb } = await import('./helpers.ts');

let app: FastifyInstance;
beforeEach(async () => { app = await buildApp(); });
afterEach(async () => { await app.close(); });
after(async () => { await pool.end(); });

type Role = 'super' | 'admin' | 'readonly' | null;

async function staff(name: string, role: Role, grants: string[] = []) {
  const s = await signInWithProvider({ provider: 'google', providerUserId: name, email: `${name}@x.io`, emailVerified: true, displayName: name });
  await pool.query('UPDATE users SET admin_role = $2, admin_permissions = $3 WHERE id = $1', [s.user.id, role, JSON.stringify(grants)]);
  return { id: s.user.id, headers: { authorization: `Bearer ${s.token}` } };
}

const call = (headers: Record<string, string>, method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) => app.inject({ method, url, headers, payload });

async function member(email: string, { sponsor = null as string | null, balance = '0', active = false, username = null as string | null } = {}) {
  const id = await createUser(email, 0);
  if (username) await pool.query('UPDATE users SET username = $2 WHERE id = $1', [id, username]);
  if (sponsor) await pool.query(`INSERT INTO sponsorships (user_id, program, sponsor_id) VALUES ($1, 'run', $2)`, [id, sponsor]);
  if (active) await pool.query(`INSERT INTO memberships (user_id, active_until) VALUES ($1, now() + interval '30 days')`, [id]);
  if (balance !== '0') await transaction((db) => post(db, { userId: id, amount: toUnits(balance), kind: 'adjustment' }));
  return id;
}

describe('back office', () => {
  beforeEach(setupDb);

  it('changes commission settings only with edit_commission, other settings only with edit_settings, and audits both', async () => {
    const boss = await staff('boss', 'super');
    const pricer = await staff('pricer', 'admin', ['edit_commission']);
    const ops = await staff('ops', 'admin', ['edit_settings']);
    const viewer = await staff('viewer', 'readonly');

    const levels = [{ type: 'percent', value: '20' }, { type: 'percent', value: '10' }];
    assert.equal((await call(ops.headers, 'PUT', '/v1/admin/settings/run', { config: { commissionLevels: levels } })).statusCode, 403);
    assert.equal((await call(viewer.headers, 'PUT', '/v1/admin/settings/run', { config: { maintenanceMode: true } })).statusCode, 403);
    assert.equal((await call(pricer.headers, 'PUT', '/v1/admin/settings/run', { config: { maintenanceMode: true } })).statusCode, 403);

    const ok = await call(pricer.headers, 'PUT', '/v1/admin/settings/run', { config: { commissionLevels: levels }, note: 'launch rates' });
    assert.equal(ok.statusCode, 200, ok.body);
    assert.deepEqual(ok.json().config.commissionLevels, levels);
    assert.equal((await call(ops.headers, 'PUT', '/v1/admin/settings/run', { config: { withdrawalsEnabled: true } })).statusCode, 200);

    // A total commission above the price is refused, whoever asks.
    const tooMuch = await call(boss.headers, 'PUT', '/v1/admin/settings/run', { config: { commissionLevels: [{ type: 'fixed', value: '26' }] } });
    assert.equal(tooMuch.statusCode, 400);
    assert.match(tooMuch.json().message, /exceeds the membership price/);

    const history = (await call(boss.headers, 'GET', '/v1/admin/settings/run/history')).json();
    assert.equal(history[1].note, 'launch rates');
    assert.equal(history[1].createdBy, 'pricer@x.io');
    const audit = (await call(viewer.headers, 'GET', '/v1/admin/audit')).json().entries;
    assert.equal(audit[0].action, 'settings.update');
    assert.equal(audit[1].detail.note, 'launch rates');
    // The public rates follow at once.
    assert.deepEqual((await app.inject({ url: '/v1/referrals/rates' })).json().run, [2000, 1000]);
  });

  it('reports revenue from memberships, extra runs and withdrawal fees, and net of commissions', async () => {
    const boss = await staff('boss', 'super');
    const get = async () => (await call(boss.headers, 'GET', '/v1/admin/dashboard')).json();
    await call(boss.headers, 'PUT', '/v1/admin/settings/run', { config: { commissionLevels: [{ type: 'percent', value: '10' }] } });
    const before = await get();

    const s = await member('s@x.io', { active: true });
    const u = await member('rev@x.io', { sponsor: s, balance: '50' });
    await buyMembership(u);
    await buyExtraRuns(u, 12);
    const { rows: v } = await pool.query('SELECT max(id) AS id FROM settings_versions');
    await pool.query(
      `INSERT INTO withdrawals (user_id, to_address, amount, fee, net_amount, status, settings_version_id, sent_at)
       VALUES ($1, '0x8ba1f109551bD432803012645Ac136ddd64DBA72', 10, 0.5, 9.5, 'sent', $2, now())`,
      [u, v[0].id],
    );
    const after = await get();
    const d = (k: string) => Number(after.period[k]) - Number(before.period[k]);
    assert.equal(d('membershipRevenue'), 25);
    assert.ok(Math.abs(d('extraRunRevenue') - 9.9999996) < 1e-9);
    assert.equal(d('extraRunsSold'), 12);
    assert.equal(d('withdrawalFees'), 0.5);
    assert.ok(Math.abs(d('revenue') - (25 + 9.9999996 + 0.5)) < 1e-9, 'revenue counts all three sources');
    assert.ok(Math.abs(d('commissions') - (2.5 + 0.99999996)) < 1e-9);
    assert.ok(Math.abs(Number(after.period.net) - (Number(after.period.revenue) - Number(after.period.commissions))) < 1e-9);
    assert.equal(after.totals.activeMembers, 2);

    // Members without finance access cannot see it.
    const viewer = await staff('viewer', 'readonly');
    assert.equal((await call(viewer.headers, 'GET', '/v1/admin/dashboard')).statusCode, 403);
  });

  it('lists members and shows one with upline, team by generation, totals and ledger', async () => {
    const viewer = await staff('viewer', 'readonly');
    const g2 = await member('g2@x.io', { username: 'top', active: true });
    const g1 = await member('g1@x.io', { username: 'mid', sponsor: g2, active: true });
    const me = await member('me@x.io', { username: 'me_user', sponsor: g1, balance: '30' });
    await member('kid@x.io', { username: 'kid', sponsor: me });
    await buyMembership(me);

    const list = (await call(viewer.headers, 'GET', '/v1/admin/members?q=me_user')).json();
    assert.equal(list.total, 1);
    assert.deepEqual([list.rows[0].sponsor, list.rows[0].balance, list.rows[0].directs], ['mid', '5', 1]);
    assert.equal((await call(viewer.headers, 'GET', '/v1/admin/members?status=active')).json().total, 3);

    const detail = (await call(viewer.headers, 'GET', `/v1/admin/members/${me}`)).json();
    assert.deepEqual(detail.upline.map((u: { username: string }) => u.username), ['mid', 'top']);
    assert.deepEqual(detail.generations, [{ generation: 1, members: 1 }]);
    assert.equal(detail.totals.memberships, 1);
    assert.deepEqual(detail.ledger.map((l: { kind: string }) => l.kind), ['membership_purchase', 'adjustment']);
    const mid = (await call(viewer.headers, 'GET', `/v1/admin/members/${g1}`)).json();
    assert.equal(mid.totals.commissionsEarned, '0', 'rates start at 0');

    const commissions = (await call((await staff('fin', 'admin', ['view_finance'])).headers, 'GET', '/v1/admin/commissions')).json();
    assert.equal(commissions.total, 0);
  });

  it('suspends and restores: signed out at once, cannot sign in, and the guards hold', async () => {
    const boss = await staff('boss', 'super');
    const mod = await staff('mod', 'admin', ['manage_members']);
    const target = await signInWithProvider({ provider: 'google', providerUserId: 't', email: 't@x.io', emailVerified: true, displayName: 'T' });
    const targetHeaders = { authorization: `Bearer ${target.token}` };

    assert.equal((await call(mod.headers, 'POST', `/v1/admin/members/${target.user.id}/suspend`, {})).statusCode, 400, 'a reason is required');
    assert.equal((await call(mod.headers, 'POST', `/v1/admin/members/${target.user.id}/suspend`, { reason: 'chargeback' })).statusCode, 200);
    assert.equal((await app.inject({ url: '/v1/account', headers: targetHeaders })).statusCode, 401);
    await assert.rejects(
      signInWithProvider({ provider: 'google', providerUserId: 't', email: 't@x.io', emailVerified: true, displayName: 'T' }),
      /disabled/,
    );
    const shown = (await call(mod.headers, 'GET', `/v1/admin/members/${target.user.id}`)).json();
    assert.equal(shown.member.suspendedReason, 'chargeback');
    assert.equal((await call(mod.headers, 'POST', `/v1/admin/members/${target.user.id}/restore`)).statusCode, 200);
    await signInWithProvider({ provider: 'google', providerUserId: 't', email: 't@x.io', emailVerified: true, displayName: 'T' });

    // An admin cannot suspend staff; nobody suspends themselves; the last super admin stays.
    assert.equal((await call(mod.headers, 'POST', `/v1/admin/members/${boss.id}/suspend`, { reason: 'x' })).statusCode, 403);
    assert.equal((await call(boss.headers, 'POST', `/v1/admin/members/${boss.id}/suspend`, { reason: 'x' })).statusCode, 400);
    const boss2 = await staff('boss2', 'super');
    assert.equal((await call(boss2.headers, 'POST', `/v1/admin/members/${boss.id}/suspend`, { reason: 'left' })).statusCode, 200);
    const last = await call(boss.headers, 'POST', `/v1/admin/members/${boss2.id}/suspend`, { reason: 'x' });
    assert.equal(last.statusCode, 401, 'a suspended admin is signed out');
    const plain = await staff('plain', null);
    assert.equal((await call(plain.headers, 'POST', `/v1/admin/members/${boss2.id}/suspend`, { reason: 'x' })).statusCode, 403);
  });

  it('adjusts a USDT balance through the ledger: super admins only, with a reason, never below zero', async () => {
    const boss = await staff('boss', 'super');
    const mod = await staff('mod', 'admin', ['manage_members', 'view_finance', 'process_withdrawals', 'edit_commission']);
    const u = await member('u@x.io');
    const adj = (headers: Record<string, string>, body: object) => call(headers, 'POST', `/v1/admin/members/${u}/adjust-usdt`, body);
    assert.equal((await adj(mod.headers, { amount: '10', reason: 'refund' })).statusCode, 403);
    assert.equal((await adj(boss.headers, { amount: '10' })).statusCode, 400);
    assert.equal((await adj(boss.headers, { amount: '0', reason: 'nothing' })).statusCode, 400);
    const ok = await adj(boss.headers, { amount: '10.5', reason: 'refund of a double charge' });
    assert.equal(ok.json().balance, '10.5');
    assert.equal((await adj(boss.headers, { amount: '-11', reason: 'too much' })).statusCode, 402);
    const log = (await call(boss.headers, 'GET', `/v1/admin/audit?target=${u}`)).json().entries;
    assert.equal(log[0].action, 'member.adjust_balance');
    assert.equal(log[0].detail.reason, 'refund of a double charge');
  });

  it('grants an admin individual permissions; never staff-only powers; and exports the audit log safely', async () => {
    const boss = await staff('boss', 'super');
    const mod = await staff('mod', 'admin');
    assert.equal((await call(mod.headers, 'GET', '/v1/admin/dashboard')).statusCode, 403);
    const grant = (permissions: string[]) => call(boss.headers, 'PUT', `/v1/admin/users/${mod.id}/permissions`, { permissions });
    assert.equal((await grant(['treasury'])).statusCode, 400);
    assert.equal((await grant(['adjust_balances'])).statusCode, 400);
    assert.equal((await grant(['view_finance', 'view_audit'])).statusCode, 204);
    assert.equal((await call(mod.headers, 'GET', '/v1/admin/dashboard')).statusCode, 200);
    const me = (await call(mod.headers, 'GET', '/v1/admin/me')).json();
    assert.ok(me.permissions.includes('view_finance'));
    assert.equal((await call(mod.headers, 'PUT', `/v1/admin/users/${mod.id}/permissions`, { permissions: [] })).statusCode, 403);

    // Demoting to readonly drops the grants.
    await call(boss.headers, 'PUT', `/v1/admin/users/${mod.id}/role`, { role: 'readonly' });
    assert.equal((await call(mod.headers, 'GET', '/v1/admin/dashboard')).statusCode, 403);

    await pool.query(`INSERT INTO admin_audit (actor_email, action, detail) VALUES ('=cmd()@x.io', 'test.formula', '{}')`);
    const csv = await call(boss.headers, 'GET', '/v1/admin/audit.csv');
    assert.equal(csv.statusCode, 200);
    assert.match(csv.headers['content-type'] as string, /text\/csv/);
    assert.ok(csv.body.includes("'=cmd()@x.io"), 'formula-looking cells are neutralised');
    const staffList = (await call(boss.headers, 'GET', '/v1/admin/staff')).json();
    assert.ok(staffList.staff.some((s: { email: string }) => s.email === 'boss@x.io'));
  });
});
