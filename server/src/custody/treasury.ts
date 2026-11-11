import { randomBytes } from 'node:crypto';
import { verifyMessage } from 'ethers';

import { pool, transaction } from '../db/pool.ts';
import { env } from '../config/env.ts';
import { mailer, type Mail } from '../auth/mailer.ts';
import { audit, type Actor } from '../admin/audit.ts';
import { ApiError } from '../lib/errors.ts';
import { normaliseAddress } from './wallet.ts';

/**
 * The treasury address (ported from ALLIAPP-Current, services/treasury.js). Set once from the server
 * shell before launch; every later change needs a super admin with a fresh session, a signature from
 * the NEW wallet (which also rules out typos), and a waiting period during which any super admin can
 * cancel it. Every super admin is emailed when a change is requested or cancelled.
 */

const CHALLENGE_MINUTES = 15;

export type TreasuryRow = { id: string; address: string; applied_at: Date | null; effective_at: Date };

/** Promotes any pending change whose waiting period is over, then returns the current treasury. */
export async function currentTreasury(): Promise<TreasuryRow | null> {
  await pool.query(
    `UPDATE treasury_changes SET status = 'applied', applied_at = now()
      WHERE status = 'pending' AND effective_at <= now()`,
  );
  const { rows } = await pool.query<TreasuryRow>(
    `SELECT id::text, address, applied_at, effective_at FROM treasury_changes
      WHERE status = 'applied' ORDER BY effective_at DESC, id DESC LIMIT 1`,
  );
  return rows[0] ?? null;
}

export async function pendingTreasuryChanges() {
  const { rows } = await pool.query(
    `SELECT t.id::text, t.address, t.requested_at, t.effective_at, u.email AS requested_by_email
       FROM treasury_changes t LEFT JOIN users u ON u.id = t.requested_by
      WHERE t.status = 'pending' AND t.effective_at > now() ORDER BY t.id`,
  );
  return rows;
}

/** The initial treasury, from the command line before launch. Takes effect at once. */
export async function setInitialTreasury(address: string): Promise<string> {
  const addr = normaliseAddress(address);
  if (!addr) throw ApiError.badRequest('bad_address', 'Not a valid address');
  if (await currentTreasury()) throw ApiError.conflict('treasury_set', 'A treasury is already set — use the back office to change it');
  await pool.query(
    `INSERT INTO treasury_changes (address, status, effective_at, applied_at) VALUES ($1, 'applied', now(), now())`,
    [addr],
  );
  await audit(pool, null, 'treasury.initial', null, { address: addr });
  return addr;
}

export type TreasuryActor = Actor & { isSuper: boolean; sessionCreatedAt: Date };

function assertSuper(admin: TreasuryActor): void {
  if (!admin.isSuper) throw ApiError.forbidden('forbidden', 'Only a super admin can change the treasury');
}

/**
 * Step 1: a message for the NEW treasury wallet to sign. Signing proves the super admin controls that
 * wallet, which also rules out typos and pasted-wrong addresses.
 */
export async function createTreasuryChallenge(admin: TreasuryActor, address: unknown) {
  assertSuper(admin);
  const addr = normaliseAddress(address);
  if (!addr) throw ApiError.badRequest('bad_address', 'Not a valid BNB Chain address');
  const nonce = randomBytes(16).toString('hex');
  const message = ['ALLI treasury change', `New treasury address: ${addr}`, `Requested by: ${admin.email}`, `Nonce: ${nonce}`].join('\n');
  await pool.query(
    `INSERT INTO treasury_challenges (nonce, requested_by, address, message, expires_at)
     VALUES ($1, $2, $3, $4, now() + ($5 || ' minutes')::interval)`,
    [nonce, admin.id, addr, message, String(CHALLENGE_MINUTES)],
  );
  return { nonce, message, address: addr };
}

/** Step 2: submit the signature. The change is scheduled, not applied. */
export async function requestTreasuryChange(admin: TreasuryActor, input: { nonce: unknown; signature: unknown }, ip: string | null = null) {
  assertSuper(admin);
  const ageMin = (Date.now() - admin.sessionCreatedAt.getTime()) / 60_000;
  if (!(ageMin <= env.RECENT_AUTH_MINUTES)) {
    throw ApiError.forbidden(
      'recent_signin_required',
      `For security, sign in again (within the last ${env.RECENT_AUTH_MINUTES} minutes) before changing the treasury`,
    );
  }
  const change = await transaction(async (db) => {
    const { rows } = await db.query<{ nonce: string; address: string; message: string }>(
      `SELECT nonce, address, message FROM treasury_challenges
        WHERE nonce = $1 AND requested_by = $2 AND used_at IS NULL AND expires_at > now() FOR UPDATE`,
      [String(input.nonce ?? ''), admin.id],
    );
    const ch = rows[0];
    if (!ch) throw ApiError.badRequest('challenge_expired', 'Signing request expired. Start again.');
    let signer: string | null;
    try {
      signer = verifyMessage(ch.message, String(input.signature ?? ''));
    } catch {
      signer = null;
    }
    if (!signer || signer !== ch.address) {
      throw ApiError.badRequest('bad_signature', 'Signature does not match the new treasury address');
    }
    await db.query('UPDATE treasury_challenges SET used_at = now() WHERE nonce = $1', [ch.nonce]);
    const { rows: inserted } = await db.query<{ id: string; address: string; effective_at: Date }>(
      `INSERT INTO treasury_changes (address, status, signature, message, requested_by, effective_at)
       VALUES ($1, 'pending', $2, $3, $4, now() + ($5 || ' hours')::interval) RETURNING id::text, address, effective_at`,
      [ch.address, String(input.signature), ch.message, admin.id, String(env.TREASURY_CHANGE_DELAY_HOURS)],
    );
    const row = inserted[0]!;
    await audit(db, admin, 'treasury.change_requested', null, { id: row.id, address: row.address, effectiveAt: row.effective_at }, ip);
    return row;
  });
  await notifySuperAdmins({
    subject: 'ALLI: treasury address change requested',
    text: [
      `${admin.email} requested a treasury change to:`,
      change.address,
      '',
      `It takes effect at ${change.effective_at.toISOString()} (UTC).`,
      'If you did not expect this, sign in to the back office and cancel it immediately.',
    ].join('\n'),
  });
  return change;
}

export async function cancelTreasuryChange(admin: TreasuryActor, id: string, ip: string | null = null): Promise<void> {
  if (!admin.isSuper) throw ApiError.forbidden('forbidden', 'Only a super admin can cancel a treasury change');
  await transaction(async (db) => {
    const { rowCount } = await db.query(
      `UPDATE treasury_changes SET status = 'cancelled', cancelled_by = $1, cancelled_at = now()
        WHERE id = $2 AND status = 'pending' AND effective_at > now()`,
      [admin.id, id],
    );
    if (!rowCount) throw ApiError.badRequest('no_pending_change', 'No pending change with that id (it may already be in effect)');
    await audit(db, admin, 'treasury.change_cancelled', null, { id }, ip);
  });
  await notifySuperAdmins({ subject: 'ALLI: treasury change cancelled', text: `${admin.email} cancelled pending treasury change #${id}.` });
}

async function notifySuperAdmins(msg: Omit<Mail, 'to'>): Promise<void> {
  const { rows } = await pool.query<{ email: string }>(`SELECT email FROM users WHERE admin_role = 'super' AND email IS NOT NULL`);
  const extra = env.TREASURY_ALERT_EMAILS.split(',').map((s) => s.trim()).filter(Boolean);
  for (const to of new Set([...rows.map((r) => r.email), ...extra])) {
    try {
      await mailer.send({ to, ...msg });
    } catch (error) {
      console.error('[treasury] alert email failed', { to, error });
    }
  }
}
