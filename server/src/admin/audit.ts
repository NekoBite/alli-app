import { pool, type Db } from '../db/pool.ts';

type Queryable = Db | typeof pool;

export type Actor = { id: string; email: string | null };

/** One append-only row in admin_audit. `actor` null = the system (a CLI script, a worker). */
export async function audit(
  db: Queryable,
  actor: Actor | null,
  action: string,
  targetId: string | null,
  detail: Record<string, unknown> = {},
  ip: string | null = null,
): Promise<void> {
  await db.query(
    'INSERT INTO admin_audit (actor_id, actor_email, action, target_id, detail, ip) VALUES ($1, $2, $3, $4, $5, $6)',
    [actor?.id ?? null, actor?.email ?? null, action, targetId, JSON.stringify(detail), ip],
  );
}
