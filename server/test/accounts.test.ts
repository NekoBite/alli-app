import assert from 'node:assert/strict';
import { after, afterEach, beforeEach, describe, it } from 'node:test';

import type { FastifyInstance } from 'fastify';

const { pool, transaction } = await import('../src/db/pool.ts');
const { buildApp } = await import('../src/app.ts');
const { outbox } = await import('../src/auth/mailer.ts');
const { signInWithProvider } = await import('../src/auth/service.ts');
const { hashPassword, passwordProblem, verifyPassword } = await import('../src/account/passwords.ts');
const { post } = await import('../src/custody/ledger.ts');
const { currentSettings, saveSettings } = await import('../src/custody/settings.ts');
const { toUnits } = await import('../src/lib/money.ts');
const { setupDb } = await import('./helpers.ts');

// A fresh app per test: the rate limits are per instance, and every test request comes from one IP.
let app: FastifyInstance;
beforeEach(async () => { app = await buildApp(); });
afterEach(async () => { await app.close(); });
after(async () => { await pool.end(); });

async function settings(patch: Record<string, unknown>) {
  const { config } = await currentSettings();
  await transaction((db) => saveSettings(db, { actor: null, config: { ...config, ...patch } }));
}

/** Signs in through the real email-code road. Returns the session body and auth headers. */
async function login(email: string, ref?: string) {
  await app.inject({ method: 'POST', url: '/v1/auth/request-code', payload: { email } });
  const mail = outbox().filter((m) => m.to === email.trim().toLowerCase()).at(-1)!;
  const code = mail.subject.match(/(\d{6})/)![1];
  const res = await app.inject({ method: 'POST', url: '/v1/auth/verify-code', payload: { email, code, ref } });
  return { res, headers: { authorization: `Bearer ${res.json().token}` } };
}

const signIn = (email: string, password: string) => app.inject({ method: 'POST', url: '/v1/auth/login', payload: { email, password } });
const putPassword = (headers: Record<string, string>, password: string) => app.inject({ method: 'PUT', url: '/v1/account/password', headers, payload: { password } });
const account = async (headers: Record<string, string>) => (await app.inject({ url: '/v1/account', headers })).json();

describe('passwords', () => {
  beforeEach(async () => { await setupDb(); outbox().length = 0; });

  it('hashes are salted, verify, and reject a wrong password or a mangled hash', async () => {
    const a = await hashPassword('correct horse battery');
    const b = await hashPassword('correct horse battery');
    assert.notEqual(a, b);
    assert.match(a, /^scrypt\$32768\$8\$3\$/);
    assert.equal(await verifyPassword('correct horse battery', a), true);
    assert.equal(await verifyPassword('correct horse batterz', a), false);
    assert.equal(await verifyPassword('x', 'not-a-hash'), false);
    assert.equal(await verifyPassword('x', null), false);
  });

  it('rules: length only, and not the email address', () => {
    assert.equal(passwordProblem('longenough', 'a@b.co'), null);
    assert.match(passwordProblem('short', 'a@b.co')!, /at least 8/);
    assert.match(passwordProblem('x'.repeat(129), 'a@b.co')!, /at most 128/);
    assert.match(passwordProblem('A@B.co.uk', 'a@b.co.uk')!, /email/);
    assert.match(passwordProblem(undefined, 'a@b.co')!, /Enter a password/);
  });

  it('sign-up asks for a password after the code; once set, password sign-in works', async () => {
    const { res, headers } = await login('fresh@example.com');
    assert.equal(res.json().isNew, true);
    assert.equal(res.json().needsPassword, true);
    assert.equal(res.json().needsUsername, true);
    assert.deepEqual([(await account(headers)).needsPassword, (await account(headers)).hasPassword], [true, false]);

    assert.equal((await putPassword(headers, 'short')).statusCode, 400);
    assert.equal((await putPassword(headers, 'a good password')).statusCode, 204);
    const after = await account(headers);
    assert.deepEqual([after.needsPassword, after.hasPassword], [false, true]);

    const ok = await signIn('Fresh@Example.com', 'a good password');
    assert.equal(ok.statusCode, 200, ok.body);
    assert.equal(ok.json().needsUsername, true);
    assert.equal(ok.json().needsPassword, false);
    const other = { authorization: `Bearer ${ok.json().token}` };
    assert.equal((await account(other)).email, 'fresh@example.com');
    assert.ok(!JSON.stringify(await account(other)).includes('scrypt'), 'the hash is never sent to the client');
  });

  it('gives a wrong password, an unknown email and a staff account the same refusal', async () => {
    const { headers } = await login('known@example.com');
    await putPassword(headers, 'a good password');
    const staff = await signInWithProvider({ provider: 'google', providerUserId: 'st', email: 'staff@example.com', emailVerified: true, displayName: 'S' });
    await pool.query(`UPDATE users SET admin_role = 'admin' WHERE id = $1`, [staff.user.id]);
    for (const r of [
      await signIn('known@example.com', 'wrong password'),
      await signIn('nobody@example.com', 'a good password'),
      await signIn('staff@example.com', 'a good password'),
      await signIn('known@example.com', 'x'.repeat(128)),
    ]) {
      assert.equal(r.statusCode, 401);
      assert.equal(r.json().message, 'Incorrect email or password');
    }
    // Staff cannot set one either.
    assert.equal((await putPassword({ authorization: `Bearer ${staff.token}` }, 'a good password')).statusCode, 403);
  });

  it('pauses the account after 10 wrong passwords; the emailed code still works', async () => {
    const { headers } = await login('brute@example.com');
    await putPassword(headers, 'the real password');
    for (let i = 0; i < 10; i++) assert.equal((await signIn('brute@example.com', `guess ${i}`)).statusCode, 401);
    // A new instance resets the per-IP route limit, so the 429 below is the account's own lock.
    await app.close();
    app = await buildApp();
    const locked = await signIn('brute@example.com', 'the real password');
    assert.equal(locked.statusCode, 429);
    assert.equal(locked.json().code, 'password_locked');
    const viaCode = await login('brute@example.com');
    assert.equal(viaCode.res.statusCode, 200);
    assert.equal(viaCode.res.json().needsPassword, false);
    await pool.query(`UPDATE users SET pw_locked_until = now() - interval '1 minute' WHERE email = 'brute@example.com'`);
    await app.close();
    app = await buildApp();
    assert.equal((await signIn('brute@example.com', 'the real password')).statusCode, 200);
    const { rows } = await pool.query(`SELECT pw_failed_count FROM users WHERE email = 'brute@example.com'`);
    assert.equal(rows[0].pw_failed_count, 0);
  });

  it('an account without a password gets a code instead, and nothing is signed in', async () => {
    await login('legacy@example.com');
    outbox().length = 0;
    const r = await signIn('legacy@example.com', 'anything at all');
    assert.equal(r.statusCode, 200);
    assert.deepEqual(r.json(), { needsPassword: true });
    assert.ok(outbox().some((m) => m.to === 'legacy@example.com'));
  });

  it('changing an existing password needs a fresh emailed code, and signs out every other session', async () => {
    const first = await login('change@example.com');
    await putPassword(first.headers, 'first password');
    const viaPassword = await signIn('change@example.com', 'first password');
    const pwHeaders = { authorization: `Bearer ${viaPassword.json().token}` };
    const denied = await putPassword(pwHeaders, 'second password');
    assert.equal(denied.statusCode, 403);
    assert.equal(denied.json().code, 'recent_code_required');

    const fresh = await login('change@example.com');
    assert.equal((await putPassword(fresh.headers, 'second password')).statusCode, 204);
    assert.equal((await app.inject({ url: '/v1/account', headers: pwHeaders })).statusCode, 401, 'other sessions end');
    assert.equal((await signIn('change@example.com', 'second password')).statusCode, 200);

    await pool.query(`UPDATE sessions SET otp_at = now() - interval '20 minutes'`);
    assert.equal((await putPassword(fresh.headers, 'third password')).statusCode, 403, 'the code must be recent');
  });
});

describe('usernames, invites and sign-up', () => {
  beforeEach(async () => { await setupDb(); outbox().length = 0; });

  const setUsername = (headers: Record<string, string>, username: string) =>
    app.inject({ method: 'PUT', url: '/v1/account/username', headers, payload: { username } });

  it('sets a username once, unique ignoring case, not reserved', async () => {
    const a = await login('a@example.com');
    const b = await login('b@example.com');
    assert.equal((await setUsername(a.headers, 'ab')).statusCode, 400);
    assert.equal((await setUsername(a.headers, 'admin')).json().code, 'reserved_username');
    assert.equal((await setUsername(a.headers, 'bad name')).statusCode, 400);
    assert.equal((await setUsername(a.headers, 'Somchai')).statusCode, 200);
    assert.equal((await setUsername(b.headers, 'somchai')).json().code, 'username_taken');
    assert.equal((await setUsername(a.headers, 'another')).json().code, 'username_set');
    const me = await account(a.headers);
    assert.equal(me.username, 'Somchai');
    assert.equal(me.referralLink, 'https://alliapp.io/r/Somchai');
  });

  it('places a new account under the invite (username or RUN code); an existing account never moves', async () => {
    const sponsor = await login('sponsor@example.com');
    await setUsername(sponsor.headers, 'sponsor1');
    const viaName = await login('child@example.com', 'SPONSOR1');
    assert.equal(viaName.res.statusCode, 200);
    assert.equal((await account(viaName.headers)).sponsor, 'sponsor1');

    const code = (await app.inject({ url: '/v1/referrals/run', headers: sponsor.headers })).json().code;
    const viaCode = await login('child2@example.com', code);
    assert.equal((await account(viaCode.headers)).sponsor, 'sponsor1');

    const other = await login('other@example.com');
    await setUsername(other.headers, 'other1');
    // A later sign-in with someone else's invite changes nothing.
    await login('child@example.com', 'other1');
    assert.equal((await account(viaName.headers)).sponsor, 'sponsor1');

    // The downline shows usernames by generation, never emails.
    await setUsername(viaName.headers, 'child1');
    const tree = (await app.inject({ url: '/v1/account/downline', headers: sponsor.headers })).json();
    assert.equal(tree.generations, 4);
    assert.deepEqual(tree.members.map((m: { generation: number }) => m.generation), [1, 1]);
    assert.ok(!JSON.stringify(tree).includes('@'));
  });

  it('with invite-only sign-up, refuses a new account without a valid invite and keeps the code usable', async () => {
    const sponsor = await login('s@example.com');
    await setUsername(sponsor.headers, 'inviter');
    await settings({ referralRequired: true });

    await app.inject({ method: 'POST', url: '/v1/auth/request-code', payload: { email: 'new@example.com' } });
    const code = outbox().filter((m) => m.to === 'new@example.com').at(-1)!.subject.match(/(\d{6})/)![1];
    const refused = await app.inject({ method: 'POST', url: '/v1/auth/verify-code', payload: { email: 'new@example.com', code } });
    assert.equal(refused.statusCode, 403);
    assert.equal(refused.json().code, 'invite_required');
    const bad = await app.inject({ method: 'POST', url: '/v1/auth/verify-code', payload: { email: 'new@example.com', code, ref: 'nobody_here' } });
    assert.equal(bad.statusCode, 403);
    // The same code still works with the invite link.
    const ok = await app.inject({ method: 'POST', url: '/v1/auth/verify-code', payload: { email: 'new@example.com', code, ref: 'inviter' } });
    assert.equal(ok.statusCode, 200, ok.body);

    // Existing accounts sign in as before; the public info says sign-up is invite-only.
    assert.equal((await login('s@example.com')).res.statusCode, 200);
    assert.equal((await app.inject({ url: '/v1/public/info' })).json().referralRequired, true);
  });

  it('buys a membership and extra runs from the balance through the API, once per idempotency key', async () => {
    await settings({ commissionLevels: [{ type: 'percent', value: '10' }] });
    const sponsor = await login('sp@example.com');
    await setUsername(sponsor.headers, 'sp_one');
    await pool.query(`INSERT INTO memberships (user_id, active_until) SELECT id, now() + interval '30 days' FROM users WHERE email = 'sp@example.com'`);
    const buyer = await login('buyer@example.com', 'sp_one');
    const { rows } = await pool.query(`SELECT id FROM users WHERE email = 'buyer@example.com'`);
    await transaction((db) => post(db, { userId: rows[0].id, amount: toUnits('40'), kind: 'adjustment' }));

    const buy = (url: string, key: string, payload?: object) =>
      app.inject({ method: 'POST', url, headers: { ...buyer.headers, 'idempotency-key': key }, payload });
    const m = await buy('/v1/account/membership', 'm-1');
    assert.equal(m.statusCode, 200, m.body);
    assert.equal(m.json().commissions[0].username, 'sp_one');
    assert.equal((await buy('/v1/account/membership', 'm-1')).json().duplicate, true);
    const x = await buy('/v1/account/extra-runs', 'x-1', { quantity: 6 });
    assert.equal(x.statusCode, 200, x.body);
    const me = await account(buyer.headers);
    assert.equal(me.balance, '10.0000002');
    assert.equal(me.runCredits, 36);
    assert.equal(me.membership.active, true);
    assert.deepEqual(me.extraRuns, { price: '0.8333333', onSale: true, maxPerMonth: 300, boughtThisMonth: 6 });
    assert.equal((await account(sponsor.headers)).balance, '2.99999998');
    const txs = (await app.inject({ url: '/v1/account/transactions', headers: sponsor.headers })).json();
    assert.deepEqual(txs.map((t: { kind: string; generation: number; fromUsername: string | null }) => [t.kind, t.generation]), [
      ['commission', 1], ['commission', 1],
    ]);
  });
});

describe('maintenance mode', () => {
  beforeEach(async () => { await setupDb(); outbox().length = 0; });

  it('closes the member API to members, not to staff, sign-in or the public endpoints', async () => {
    const member = await login('m@example.com');
    const staff = await login('staff@example.com');
    await pool.query(`UPDATE users SET admin_role = 'readonly' WHERE email = 'staff@example.com'`);
    await settings({ maintenanceMode: true, maintenanceMessage: 'Back at noon' });

    const closed = await app.inject({ url: '/v1/account', headers: member.headers });
    assert.equal(closed.statusCode, 503);
    assert.equal(closed.json().message, 'Back at noon');
    assert.equal((await app.inject({ url: '/v1/run/entitlement', headers: member.headers })).statusCode, 503);
    assert.equal((await app.inject({ url: '/v1/account', headers: staff.headers })).statusCode, 200);
    assert.equal((await login('m@example.com')).res.statusCode, 200, 'sign-in stays open');
    assert.equal((await app.inject({ url: '/v1/status' })).json().message, 'Back at noon');
    assert.equal((await app.inject({ url: '/v1/referrals/rates' })).statusCode, 200);

    await settings({ maintenanceMode: false });
    assert.equal((await app.inject({ url: '/v1/account', headers: member.headers })).statusCode, 200);
  });
});
