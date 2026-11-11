import { pool, transaction, type Db } from '../db/pool.ts';
import { env } from '../config/env.ts';
import { mailer } from '../auth/mailer.ts';
import { audit, type Actor } from '../admin/audit.ts';
import { ApiError } from '../lib/errors.ts';
import { fromUnits, tidy, toUnits } from '../lib/money.ts';
import { post } from './ledger.ts';
import { currentSettings } from './settings.ts';
import { normaliseAddress } from './wallet.ts';

/**
 * Withdrawals, ported from the live back end (ALLIAPP-Current, services/withdrawals.js).
 *
 *   member requests ─► pending_review ─admin approves─► approved ─worker signs─► sending ─confirmed─► sent
 *                           ├─ member cancels ─► cancelled   └─ admin rejects ─► rejected   └─ reverted/dropped ─► failed
 *                           └─ admin rejects ─► rejected     (rejected, cancelled and failed are refunded in full)
 *
 * The amount leaves the balance when the request is made, so the same money cannot be spent or
 * withdrawn twice. The member receives amount − fee; the fee stays with the platform.
 */

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

export type WithdrawalRow = {
  id: string;
  user_id: string;
  to_address: string;
  amount: string;
  fee: string;
  net_amount: string;
  status: string;
  reason: string | null;
  tx_hash: string | null;
  raw_tx: string | null;
  tx_nonce: string | null;
  created_at: Date;
  sent_at: Date | null;
};

/** What a member sees about their own withdrawal: no raw transaction, no internal notes. */
export function publicView(w: WithdrawalRow) {
  return {
    id: w.id,
    toAddress: w.to_address,
    amount: tidy(w.amount),
    fee: tidy(w.fee),
    netAmount: tidy(w.net_amount),
    status: w.status,
    reason: w.status === 'rejected' ? w.reason : null,
    txHash: w.tx_hash && ['sending', 'sent', 'failed'].includes(w.status) ? w.tx_hash : null,
    createdAt: w.created_at.toISOString(),
    sentAt: w.sent_at ? w.sent_at.toISOString() : null,
  };
}

/** Requested in the last 24 h and still going out (or already gone). */
async function last24hTotal(db: Db, userId: string): Promise<bigint> {
  const { rows } = await db.query<{ total: string }>(
    `SELECT COALESCE(sum(amount), 0)::text AS total FROM withdrawals
      WHERE user_id = $1 AND created_at > now() - interval '1 day'
        AND status IN ('pending_review', 'approved', 'sending', 'sent')`,
    [userId],
  );
  return toUnits(rows[0]!.total);
}

const usdtAddress = () => (env.USDT_TOKEN_ADDRESS ?? '0x55d398326f99059fF775485246999027B3197955').toLowerCase();

/** A member asks to withdraw `amount` USDT to `toAddress`. */
export async function requestWithdrawal(input: {
  userId: string;
  toAddress: unknown;
  amount: unknown;
  idempotencyKey?: string | null;
}) {
  const to = normaliseAddress(input.toAddress);
  if (!to || to === ZERO_ADDRESS) throw ApiError.badRequest('bad_address', 'Enter a valid BNB Chain (BEP-20) address');
  if (to.toLowerCase() === usdtAddress()) {
    throw ApiError.badRequest('bad_address', 'That is the USDT token contract, not a wallet. Funds sent there are lost.');
  }
  let amt: bigint;
  try {
    amt = toUnits(input.amount);
  } catch {
    throw ApiError.badRequest('bad_amount', 'Enter a valid amount');
  }

  return transaction(async (db) => {
    if (input.idempotencyKey) {
      const { rows } = await db.query<WithdrawalRow>(
        'SELECT * FROM withdrawals WHERE user_id = $1 AND idempotency_key = $2',
        [input.userId, input.idempotencyKey],
      );
      if (rows[0]) return { ...publicView(rows[0]), duplicate: true };
    }

    const settings = await currentSettings(db);
    const s = settings.config;
    if (!s.withdrawalsEnabled) throw ApiError.badRequest('withdrawals_paused', 'Withdrawals are paused at the moment. Please try again later.');
    const min = toUnits(s.minWithdrawal);
    const fee = toUnits(s.withdrawalFee);
    if (amt < min) throw ApiError.badRequest('below_minimum', `The minimum withdrawal is ${s.minWithdrawal} USDT`);
    if (amt <= fee) throw ApiError.badRequest('below_fee', `The amount must be more than the ${s.withdrawalFee} USDT fee`);

    // Sending to one of our own deposit addresses would just be re-credited as a deposit.
    const { rows: own } = await db.query('SELECT 1 FROM users WHERE lower(deposit_address) = lower($1)', [to]);
    if (own[0]) throw ApiError.badRequest('own_deposit_address', 'That is an ALLI deposit address. Withdraw to your own external wallet.');

    // Lock the member so two simultaneous requests cannot both pass the daily-limit check.
    await db.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [input.userId]);
    const limit = toUnits(s.dailyWithdrawalLimit);
    if (limit > 0n && (await last24hTotal(db, input.userId)) + amt > limit) {
      throw ApiError.badRequest('daily_limit', `This would exceed the daily withdrawal limit of ${s.dailyWithdrawalLimit} USDT`);
    }

    const auto = toUnits(s.autoApproveBelow);
    const status = auto > 0n && amt <= auto ? 'approved' : 'pending_review';
    let row: WithdrawalRow;
    try {
      const { rows } = await db.query<WithdrawalRow>(
        `INSERT INTO withdrawals (user_id, to_address, amount, fee, net_amount, status, settings_version_id, idempotency_key)
         VALUES ($1, $2, $3::numeric, $4::numeric, $5::numeric, $6, $7, $8) RETURNING *`,
        [input.userId, to, fromUnits(amt), fromUnits(fee), fromUnits(amt - fee), status, settings.id, input.idempotencyKey ?? null],
      );
      row = rows[0]!;
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw ApiError.conflict('duplicate_request', 'Duplicate request');
      throw error;
    }
    // 402 and a full rollback if the balance is too low.
    await post(db, { userId: input.userId, amount: -amt, kind: 'withdrawal', refType: 'withdrawal', refId: row.id });
    return publicView(row);
  });
}

/** Returns the money to the balance and closes the withdrawal. Runs inside a transaction. */
export async function refundWithdrawal(
  db: Db,
  w: WithdrawalRow,
  status: 'cancelled' | 'rejected' | 'failed',
  opts: { reason?: string | null; reviewerId?: string | null; error?: string | null } = {},
): Promise<void> {
  await db.query(
    `UPDATE withdrawals SET status = $2, reason = COALESCE($3, reason), error = COALESCE($4, error),
            reviewed_by = COALESCE($5, reviewed_by),
            reviewed_at = CASE WHEN $5::uuid IS NULL THEN reviewed_at ELSE COALESCE(reviewed_at, now()) END
      WHERE id = $1`,
    [w.id, status, opts.reason ?? null, opts.error ?? null, opts.reviewerId ?? null],
  );
  await post(db, { userId: w.user_id, amount: toUnits(w.amount), kind: 'withdrawal_reversal', refType: 'withdrawal', refId: w.id });
}

export async function cancelWithdrawal(userId: string, id: string): Promise<{ ok: true }> {
  return transaction(async (db) => {
    const { rows } = await db.query<WithdrawalRow>('SELECT * FROM withdrawals WHERE id = $1 AND user_id = $2 FOR UPDATE', [id, userId]);
    const w = rows[0];
    if (!w) throw ApiError.notFound('withdrawal_not_found', 'Withdrawal not found');
    if (w.status !== 'pending_review') {
      throw ApiError.badRequest('not_cancellable', 'This withdrawal is already being processed and can no longer be cancelled');
    }
    await refundWithdrawal(db, w, 'cancelled');
    return { ok: true as const };
  });
}

/** Approves pending requests (up to 200). Rows no longer pending are left alone and reported. */
export async function approveWithdrawals(actor: Actor, ids: unknown, ip: string | null = null) {
  const list = [...new Set((Array.isArray(ids) ? ids : []).map((v) => String(v)).filter((v) => /^\d+$/.test(v)))];
  if (!list.length) throw ApiError.badRequest('no_selection', 'Select at least one withdrawal');
  if (list.length > 200) throw ApiError.badRequest('too_many', 'Approve at most 200 at a time');
  return transaction(async (db) => {
    const { rowCount } = await db.query(
      `UPDATE withdrawals SET status = 'approved', reviewed_by = $1, reviewed_at = now()
        WHERE status = 'pending_review' AND id = ANY($2::bigint[])`,
      [actor.id, list],
    );
    await audit(db, actor, 'withdrawal.approve', null, { ids: list, approved: rowCount ?? 0 }, ip);
    return { approved: rowCount ?? 0, requested: list.length };
  });
}

/** Rejects and refunds a request that has not been signed yet. The member sees the reason. */
export async function rejectWithdrawal(actor: Actor, id: string, reason: unknown, ip: string | null = null) {
  const text = String(reason ?? '').trim();
  if (!text) throw ApiError.badRequest('reason_required', 'Give a reason. The user will see it.');
  const w = await transaction(async (db) => {
    const { rows } = await db.query<WithdrawalRow>('SELECT * FROM withdrawals WHERE id = $1 FOR UPDATE', [id]);
    const row = rows[0];
    if (!row) throw ApiError.notFound('withdrawal_not_found', 'Withdrawal not found');
    // Approved-but-not-yet-signed can still be pulled back; once signed it is on its way.
    if (!['pending_review', 'approved'].includes(row.status)) {
      throw ApiError.badRequest('not_rejectable', `Cannot reject a withdrawal that is ${row.status}`);
    }
    await refundWithdrawal(db, row, 'rejected', { reason: text.slice(0, 500), reviewerId: actor.id });
    await audit(db, actor, 'withdrawal.reject', row.user_id, { id, reason: text }, ip);
    return row;
  });
  await notifyUser(w.user_id, 'Your ALLI withdrawal was not approved',
    `Your withdrawal of ${tidy(w.amount)} USDT was not approved and the amount is back in your balance.\n\nReason: ${text}`);
  return { ok: true as const };
}

/** Best effort: a failed email never undoes the money movement that prompted it. */
export async function notifyUser(userId: string, subject: string, text: string): Promise<void> {
  try {
    const { rows } = await pool.query<{ email: string | null }>('SELECT email FROM users WHERE id = $1', [userId]);
    if (rows[0]?.email) await mailer.send({ to: rows[0].email, subject, text });
  } catch (error) {
    console.error('[withdrawals] email failed', { userId, error });
  }
}

export async function listUserWithdrawals(userId: string) {
  const { rows } = await pool.query<WithdrawalRow>('SELECT * FROM withdrawals WHERE user_id = $1 ORDER BY id DESC LIMIT 50', [userId]);
  return rows.map(publicView);
}
