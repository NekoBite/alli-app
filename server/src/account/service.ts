import { pool } from '../db/pool.ts';
import { ApiError } from '../lib/errors.ts';
import { tidy } from '../lib/money.ts';

const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;
const RESERVED = new Set([
  'admin', 'administrator', 'superadmin', 'root', 'support', 'help', 'system', 'allicoin', 'alli',
  'allirun', 'official', 'staff', 'moderator', 'mod', 'api', 'www', 'mail', 'security', 'treasury',
  'null', 'undefined', 'me', 'login', 'logout', 'signup', 'register', 'r',
]);

/** 3–20 letters, numbers and _, not reserved. Throws a 400 explaining why not. */
export function validateUsername(name: unknown): string {
  if (typeof name !== 'string' || !USERNAME_RE.test(name)) {
    throw ApiError.badRequest('bad_username', 'Username must be 3–20 characters: letters, numbers and _ only');
  }
  if (RESERVED.has(name.toLowerCase())) throw ApiError.badRequest('reserved_username', 'That username is reserved');
  return name;
}

/** Usernames are chosen once and never change: they are invite links people have already shared. */
export async function setUsername(userId: string, username: unknown): Promise<string> {
  const name = validateUsername(username);
  try {
    const { rowCount } = await pool.query('UPDATE users SET username = $2 WHERE id = $1 AND username IS NULL', [userId, name]);
    if (!rowCount) throw ApiError.badRequest('username_set', 'Your username is already set and cannot be changed');
  } catch (error) {
    if ((error as { code?: string }).code === '23505') throw ApiError.badRequest('username_taken', 'That username is taken');
    throw error;
  }
  return name;
}

/**
 * The member's ALLI RUN downline, generation by generation, to the depth the commission levels pay.
 * No internal ids and no emails: usernames, when and whether they are active.
 */
export async function runDownline(userId: string, depth: number, now = Date.now()) {
  const { rows } = await pool.query<{ username: string | null; generation: number; joined: Date; active_until: Date | null }>(
    `WITH RECURSIVE d AS (
       SELECT user_id, created_at, 1 AS generation FROM sponsorships WHERE program = 'run' AND sponsor_id = $1
       UNION ALL
       SELECT s.user_id, s.created_at, d.generation + 1 FROM sponsorships s
         JOIN d ON s.sponsor_id = d.user_id AND s.program = 'run'
        WHERE d.generation < $2
     )
     SELECT u.username, d.generation, u.created_at AS joined, m.active_until
       FROM d JOIN users u ON u.id = d.user_id LEFT JOIN memberships m ON m.user_id = d.user_id
      ORDER BY d.generation, u.created_at
      LIMIT 2000`,
    [userId, depth],
  );
  return rows.map((r) => ({
    username: r.username,
    generation: r.generation,
    joinedAt: r.joined.toISOString(),
    active: !!r.active_until && r.active_until.getTime() > now,
  }));
}

/** The member's USDT ledger, newest first, with who a commission came from and a deposit's tx. */
export async function usdtTransactions(userId: string) {
  const { rows } = await pool.query<{
    id: string; amount: string; kind: string; created_at: Date; generation: number | null; from_username: string | null; tx_hash: string | null;
  }>(
    `SELECT l.id::text, l.amount::text, l.kind, l.created_at, c.generation, buyer.username AS from_username, d.tx_hash
       FROM usdt_ledger l
       LEFT JOIN commissions c ON l.kind = 'commission' AND c.purchase_id::text = l.ref_id AND c.beneficiary_id = l.user_id
       LEFT JOIN users buyer ON buyer.id = c.buyer_id
       LEFT JOIN deposits d ON l.ref_type = 'deposit' AND d.id::text = l.ref_id
      WHERE l.user_id = $1 ORDER BY l.id DESC LIMIT 100`,
    [userId],
  );
  return rows.map((r) => ({
    id: r.id,
    amount: tidy(r.amount),
    kind: r.kind,
    createdAt: r.created_at.toISOString(),
    generation: r.generation,
    fromUsername: r.from_username,
    txHash: r.tx_hash,
  }));
}
