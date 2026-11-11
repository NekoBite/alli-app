import { pool, type Db } from '../db/pool.ts';
import { ApiError } from '../lib/errors.ts';
import { fromUnits, tidy } from '../lib/money.ts';

export type UsdtLedgerKind =
  | 'deposit'
  | 'membership_purchase'
  | 'extra_runs_purchase'
  | 'commission'
  | 'withdrawal'
  | 'withdrawal_reversal'
  | 'adjustment';

export const insufficientFunds = () => new ApiError(402, 'insufficient_balance', 'Insufficient balance');

/**
 * Credits (amount > 0) or debits (amount < 0) a member's USDT balance and writes the ledger row.
 * Must run inside a transaction. The debit is a conditional UPDATE, so a balance can never go
 * negative, even under double-clicks or concurrent requests; a short balance throws 402 and the
 * caller's transaction rolls back.
 */
export async function post(
  db: Db,
  entry: { userId: string; amount: bigint; kind: UsdtLedgerKind; refType?: string | null; refId?: string | null },
): Promise<void> {
  if (entry.amount === 0n) return;
  await db.query('INSERT INTO usdt_balances (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING', [entry.userId]);
  const abs = fromUnits(entry.amount < 0n ? -entry.amount : entry.amount);
  if (entry.amount > 0n) {
    await db.query('UPDATE usdt_balances SET available = available + $2::numeric WHERE user_id = $1', [entry.userId, abs]);
  } else {
    const { rowCount } = await db.query(
      'UPDATE usdt_balances SET available = available - $2::numeric WHERE user_id = $1 AND available >= $2::numeric',
      [entry.userId, abs],
    );
    if (!rowCount) throw insufficientFunds();
  }
  await db.query(
    'INSERT INTO usdt_ledger (user_id, amount, kind, ref_type, ref_id) VALUES ($1, $2::numeric, $3, $4, $5)',
    [entry.userId, fromUnits(entry.amount), entry.kind, entry.refType ?? null, entry.refId ?? null],
  );
}

/** The member's available USDT, as a decimal string ("0" when they have never had any). */
export async function balanceOf(db: Db | typeof pool, userId: string): Promise<string> {
  const { rows } = await db.query<{ available: string }>('SELECT available::text FROM usdt_balances WHERE user_id = $1', [userId]);
  return tidy(rows[0]?.available ?? '0');
}
