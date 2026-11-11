import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { currentUser } from '../auth/middleware.ts';
import { hashSecret } from '../auth/tokens.ts';
import { env } from '../config/env.ts';
import { pool, transaction } from '../db/pool.ts';
import { ApiError } from '../lib/errors.ts';
import { fromUnits, tidy, toUnits } from '../lib/money.ts';
import { post } from '../custody/ledger.ts';
import { payoutStatus } from '../custody/payouts.ts';
import { COMMISSION_KEYS, currentSettings, saveSettings, type RunSettings } from '../custody/settings.ts';
import {
  cancelTreasuryChange, createTreasuryChallenge, currentTreasury, pendingTreasuryChanges, requestTreasuryChange, type TreasuryActor,
} from '../custody/treasury.ts';
import { approveWithdrawals, rejectWithdrawal } from '../custody/withdrawals.ts';
import { audit, type Actor } from './audit.ts';
import { requireAdmin } from './middleware.ts';
import { GRANTABLE, PERMISSION_LABELS, permissionsOf, type AdminRole, type Permission } from './permissions.ts';

/**
 * The back-office API ported from the live system (ALLIAPP-Current, routes/admin.js): dashboard,
 * members, suspension, USDT adjustments, commissions, the withdrawal queue, versioned settings, the
 * payout wallet and treasury, staff permissions, and the audit log export. Every write is audited.
 */

const PAGE_SIZE = 50;

const actorOf = (request: FastifyRequest): Actor => {
  const u = currentUser(request);
  return { id: u.id, email: u.email };
};

/** ?from=YYYY-MM-DD&to=YYYY-MM-DD (inclusive, UTC). Defaults to the last `defaultDays` days. */
function dateRange(q: Record<string, unknown>, defaultDays = 30) {
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  const today = new Date();
  const to = iso.test(String(q.to ?? ''))
    ? new Date(`${String(q.to)}T00:00:00Z`)
    : new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const from = iso.test(String(q.from ?? '')) ? new Date(`${String(q.from)}T00:00:00Z`) : new Date(to.getTime() - (defaultDays - 1) * 86_400_000);
  const toExclusive = new Date(to.getTime() + 86_400_000);
  return { from, toExclusive, label: { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) } };
}

const pageOf = (q: Record<string, unknown>) => Math.max(1, Number.parseInt(String(q.page ?? ''), 10) || 1);
const like = (s: string) => `%${s.replace(/[%_\\]/g, '\\$&')}%`;
const csvCell = (v: unknown): string => {
  const s = v === null || v === undefined ? '' : v instanceof Date ? v.toISOString() : typeof v === 'object' ? JSON.stringify(v) : String(v);
  // Prefix formula-looking cells so spreadsheets don't execute them.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
/** Commission amounts are raw token units (NUMERIC(78,0)); shown as USDT decimals. */
const unitsToUsdt = (raw: string | null | undefined) => fromUnits(BigInt(raw ?? '0'));

async function runDepth(): Promise<number> {
  return Math.max(1, (await currentSettings()).config.commissionLevels.length);
}

export async function backofficeRoutes(app: FastifyInstance): Promise<void> {
  // ======================= Dashboard =======================
  app.get('/v1/admin/dashboard', { preHandler: requireAdmin('view_finance') }, async (request) => {
    const r = dateRange(request.query as Record<string, unknown>);
    const { rows: totals } = await pool.query(
      `SELECT (SELECT count(*) FROM users WHERE admin_role IS NULL)::int AS members,
              (SELECT count(*) FROM users u JOIN memberships m ON m.user_id = u.id
                WHERE u.admin_role IS NULL AND m.active_until > now())::int AS "activeMembers",
              (SELECT count(*) FROM users WHERE disabled_at IS NOT NULL)::int AS suspended,
              (SELECT count(*) FROM withdrawals WHERE status = 'pending_review')::int AS "pendingWithdrawals",
              (SELECT COALESCE(sum(amount), 0) FROM withdrawals WHERE status = 'pending_review')::text AS "pendingWithdrawalsAmount",
              (SELECT COALESCE(sum(available), 0) FROM usdt_balances)::text AS "memberBalances"`,
    );
    const { rows: period } = await pool.query(
      `SELECT (SELECT count(*) FROM users WHERE admin_role IS NULL AND created_at >= $1 AND created_at < $2)::int AS "newMembers",
              (SELECT count(*) FROM purchases WHERE kind = 'membership' AND created_at >= $1 AND created_at < $2)::int AS memberships,
              (SELECT COALESCE(sum(price), 0) FROM purchases WHERE kind = 'membership' AND created_at >= $1 AND created_at < $2)::text AS "membershipRevenue",
              (SELECT COALESCE(sum(quantity), 0) FROM purchases WHERE kind = 'extra_runs' AND created_at >= $1 AND created_at < $2)::int AS "extraRunsSold",
              (SELECT COALESCE(sum(price), 0) FROM purchases WHERE kind = 'extra_runs' AND created_at >= $1 AND created_at < $2)::text AS "extraRunRevenue",
              (SELECT COALESCE(sum(amount), 0) FROM commissions WHERE credited AND created_at >= $1 AND created_at < $2)::text AS "commissionUnits",
              (SELECT count(*) FROM commissions WHERE credited AND created_at >= $1 AND created_at < $2)::int AS "commissionPayouts",
              (SELECT COALESCE(sum(amount), 0) FROM deposits WHERE created_at >= $1 AND created_at < $2)::text AS deposits,
              (SELECT count(*) FROM deposits WHERE created_at >= $1 AND created_at < $2)::int AS "depositCount",
              (SELECT COALESCE(sum(net_amount), 0) FROM withdrawals WHERE status = 'sent' AND sent_at >= $1 AND sent_at < $2)::text AS "withdrawalsPaid",
              (SELECT count(*) FROM withdrawals WHERE status = 'sent' AND sent_at >= $1 AND sent_at < $2)::int AS "withdrawalsPaidCount",
              (SELECT COALESCE(sum(fee), 0) FROM withdrawals WHERE status = 'sent' AND sent_at >= $1 AND sent_at < $2)::text AS "withdrawalFees"`,
      [r.from, r.toExclusive],
    );
    const p = period[0]!;
    const commissions = BigInt(p.commissionUnits as string);
    // Revenue = everything members paid the platform: memberships + extra runs + withdrawal fees.
    const revenue = toUnits(p.membershipRevenue) + toUnits(p.extraRunRevenue) + toUnits(p.withdrawalFees);
    const { rows: daily } = await pool.query(
      `SELECT to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
              count(*) FILTER (WHERE kind = 'membership')::int AS memberships,
              COALESCE(sum(quantity) FILTER (WHERE kind = 'extra_runs'), 0)::int AS "extraRuns",
              sum(price)::text AS revenue, sum(commission_total)::text AS commissions
         FROM purchases WHERE created_at >= $1 AND created_at < $2 GROUP BY 1 ORDER BY 1`,
      [r.from, r.toExclusive],
    );
    const t = totals[0]!;
    return {
      range: r.label,
      totals: { ...t, pendingWithdrawalsAmount: tidy(t.pendingWithdrawalsAmount), memberBalances: tidy(t.memberBalances) },
      period: {
        ...p,
        commissionUnits: undefined,
        commissions: fromUnits(commissions),
        membershipRevenue: tidy(p.membershipRevenue),
        extraRunRevenue: tidy(p.extraRunRevenue),
        deposits: tidy(p.deposits),
        withdrawalsPaid: tidy(p.withdrawalsPaid),
        withdrawalFees: tidy(p.withdrawalFees),
        revenue: fromUnits(revenue),
        net: fromUnits(revenue - commissions),
      },
      daily: daily.map((d) => ({ ...d, revenue: tidy(d.revenue), commissions: tidy(d.commissions) })),
      payout: await payoutStatus(),
      treasury: await currentTreasury(),
    };
  });

  // ======================= Members =======================
  app.get('/v1/admin/members', { preHandler: requireAdmin('view') }, async (request) => {
    const q = request.query as Record<string, unknown>;
    const where = ['u.admin_role IS NULL'];
    const args: unknown[] = [];
    const arg = (v: unknown) => { args.push(v); return `$${args.length}`; };
    const search = String(q.q ?? '').trim();
    if (search) {
      const l = arg(like(search));
      where.push(`(u.email ILIKE ${l} OR u.username ILIKE ${l} OR lower(u.deposit_address) = lower(${arg(search)}))`);
    }
    if (q.status === 'active') where.push('m.active_until > now() AND u.disabled_at IS NULL');
    if (q.status === 'inactive') where.push('(m.active_until IS NULL OR m.active_until <= now()) AND u.disabled_at IS NULL');
    if (q.status === 'suspended') where.push('u.disabled_at IS NOT NULL');
    if (q.from || q.to) {
      const r = dateRange(q, 3650);
      where.push(`u.created_at >= ${arg(r.from)} AND u.created_at < ${arg(r.toExclusive)}`);
    }
    const from = `FROM users u LEFT JOIN memberships m ON m.user_id = u.id WHERE ${where.join(' AND ')}`;
    const page = pageOf(q);
    const { rows: count } = await pool.query(`SELECT count(*)::int AS total ${from}`, args);
    const { rows } = await pool.query(
      `SELECT u.id, u.email, u.username, u.display_name, m.active_until AS "membershipExpiresAt",
              (SELECT COALESCE(sum(delta), 0) FROM credit_ledger WHERE user_id = u.id)::int AS "runCredits",
              u.created_at AS "createdAt", u.disabled_at AS "suspendedAt",
              (SELECT s.username FROM sponsorships sp JOIN users s ON s.id = sp.sponsor_id WHERE sp.user_id = u.id AND sp.program = 'run') AS sponsor,
              COALESCE((SELECT available FROM usdt_balances WHERE user_id = u.id), 0)::text AS balance,
              (SELECT count(*) FROM sponsorships d WHERE d.sponsor_id = u.id AND d.program = 'run')::int AS directs
         ${from} ORDER BY u.created_at DESC, u.id LIMIT ${arg(PAGE_SIZE)} OFFSET ${arg((page - 1) * PAGE_SIZE)}`,
      args,
    );
    return { rows: rows.map((r) => ({ ...r, balance: tidy(r.balance) })), total: count[0]!.total, page, pageSize: PAGE_SIZE };
  });

  app.get('/v1/admin/members/:id', { preHandler: requireAdmin('view') }, async (request) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const { rows } = await pool.query(
      `SELECT u.id, u.email, u.username, u.display_name AS "displayName", u.admin_role AS role, u.shoe_tier AS "shoeTier",
              m.active_until AS "membershipExpiresAt", u.created_at AS "createdAt", u.deposit_address AS "depositAddress",
              u.wallet_address AS "walletAddress", u.disabled_at AS "suspendedAt", u.disabled_reason AS "suspendedReason",
              COALESCE((SELECT available FROM usdt_balances WHERE user_id = u.id), 0)::text AS balance,
              (SELECT COALESCE(sum(delta), 0) FROM credit_ledger WHERE user_id = u.id)::int AS "runCredits"
         FROM users u LEFT JOIN memberships m ON m.user_id = u.id WHERE u.id = $1`,
      [id],
    );
    const member = rows[0];
    if (!member) throw ApiError.notFound('user_not_found', 'Member not found');
    const depth = await runDepth();
    const { rows: upline } = await pool.query(
      `WITH RECURSIVE up AS (
         SELECT sponsor_id, 1 AS generation FROM sponsorships WHERE user_id = $1 AND program = 'run'
         UNION ALL
         SELECT s.sponsor_id, up.generation + 1 FROM sponsorships s JOIN up ON s.user_id = up.sponsor_id AND s.program = 'run'
          WHERE up.generation < $2)
       SELECT up.generation, u.id, u.username, u.email FROM up JOIN users u ON u.id = up.sponsor_id ORDER BY up.generation`,
      [id, depth],
    );
    const { rows: generations } = await pool.query(
      `WITH RECURSIVE t AS (
         SELECT user_id, 1 AS g FROM sponsorships WHERE sponsor_id = $1 AND program = 'run'
         UNION ALL SELECT s.user_id, t.g + 1 FROM sponsorships s JOIN t ON s.sponsor_id = t.user_id AND s.program = 'run' WHERE t.g < $2)
       SELECT g AS generation, count(*)::int AS members FROM t GROUP BY g ORDER BY g`,
      [id, depth],
    );
    const { rows: ledger } = await pool.query(
      'SELECT id::text, amount::text, kind, ref_type AS "refType", ref_id AS "refId", created_at AS "createdAt" FROM usdt_ledger WHERE user_id = $1 ORDER BY id DESC LIMIT 100',
      [id],
    );
    const { rows: withdrawals } = await pool.query(
      `SELECT id::text, to_address AS "toAddress", amount::text, net_amount::text AS "netAmount", status, tx_hash AS "txHash", created_at AS "createdAt"
         FROM withdrawals WHERE user_id = $1 ORDER BY id DESC LIMIT 50`,
      [id],
    );
    const { rows: sums } = await pool.query(
      `SELECT (SELECT COALESCE(sum(amount), 0) FROM deposits WHERE user_id = $1)::text AS deposited,
              (SELECT COALESCE(sum(amount), 0) FROM commissions WHERE beneficiary_id = $1 AND credited)::text AS "commissionUnits",
              (SELECT COALESCE(sum(net_amount), 0) FROM withdrawals WHERE user_id = $1 AND status = 'sent')::text AS withdrawn,
              (SELECT count(*) FROM purchases WHERE user_id = $1 AND kind = 'membership')::int AS memberships,
              (SELECT COALESCE(sum(quantity), 0) FROM purchases WHERE user_id = $1 AND kind = 'extra_runs')::int AS "extraRunsBought"`,
      [id],
    );
    const s = sums[0]!;
    return {
      member: { ...member, balance: tidy(member.balance) },
      upline,
      generations,
      totals: {
        deposited: tidy(s.deposited), commissionsEarned: unitsToUsdt(s.commissionUnits), withdrawn: tidy(s.withdrawn),
        memberships: s.memberships, extraRunsBought: s.extraRunsBought,
      },
      ledger: ledger.map((l) => ({ ...l, amount: tidy(l.amount) })),
      withdrawals: withdrawals.map((w) => ({ ...w, amount: tidy(w.amount), netAmount: tidy(w.netAmount) })),
    };
  });

  const Reason = z.object({ reason: z.string().trim().min(1).max(500) });

  app.post('/v1/admin/members/:id/suspend', { preHandler: requireAdmin('manage_members') }, async (request) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const { reason } = Reason.parse(request.body ?? {});
    await setSuspended(actorOf(request), request.adminRole!, id, true, reason, request.ip);
    return { ok: true };
  });

  app.post('/v1/admin/members/:id/restore', { preHandler: requireAdmin('manage_members') }, async (request) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    await setSuspended(actorOf(request), request.adminRole!, id, false, null, request.ip);
    return { ok: true };
  });

  // Manual USDT correction: super only, reason required, through the ledger, audited.
  app.post('/v1/admin/members/:id/adjust-usdt', { preHandler: requireAdmin('adjust_balances') }, async (request) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const body = z.object({ amount: z.union([z.string(), z.number()]), reason: z.string().trim().min(3).max(300) }).parse(request.body);
    let amount: bigint;
    try {
      amount = toUnits(body.amount);
    } catch {
      throw ApiError.badRequest('bad_amount', 'Enter an amount, e.g. 10 or -10');
    }
    if (amount === 0n) throw ApiError.badRequest('bad_amount', 'Amount cannot be zero');
    const actor = actorOf(request);
    await transaction(async (db) => {
      const { rows } = await db.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [id]);
      if (!rows[0]) throw ApiError.notFound('user_not_found', 'No such account.');
      await post(db, { userId: id, amount, kind: 'adjustment', refType: 'admin', refId: actor.id });
      await audit(db, actor, 'member.adjust_balance', id, { amount: fromUnits(amount), reason: body.reason }, request.ip);
    });
    return { ok: true, balance: tidy((await pool.query('SELECT available::text FROM usdt_balances WHERE user_id = $1', [id])).rows[0]?.available) };
  });

  // ======================= Commissions =======================
  app.get('/v1/admin/commissions', { preHandler: requireAdmin('view_finance') }, async (request) => {
    const q = request.query as Record<string, unknown>;
    const r = dateRange(q);
    const args: unknown[] = [r.from, r.toExclusive];
    const arg = (v: unknown) => { args.push(v); return `$${args.length}`; };
    const where = ['c.created_at >= $1 AND c.created_at < $2'];
    const gen = Number.parseInt(String(q.generation ?? ''), 10);
    if (gen > 0) where.push(`c.generation = ${arg(gen)}`);
    if (['run', 'garden', 'market', 'card'].includes(String(q.program))) where.push(`c.program = ${arg(q.program)}`);
    const search = String(q.q ?? '').trim();
    if (search) {
      const l = arg(like(search));
      where.push(`(ben.email ILIKE ${l} OR ben.username ILIKE ${l} OR buyer.email ILIKE ${l} OR buyer.username ILIKE ${l})`);
    }
    const from = `FROM commissions c LEFT JOIN users ben ON ben.id = c.beneficiary_id JOIN users buyer ON buyer.id = c.buyer_id
                  LEFT JOIN purchases p ON p.id = c.purchase_id WHERE ${where.join(' AND ')}`;
    const page = pageOf(q);
    const { rows: agg } = await pool.query(
      `SELECT count(*)::int AS total, COALESCE(sum(c.amount) FILTER (WHERE c.symbol = 'USDT' AND c.beneficiary_id IS NOT NULL), 0)::text AS units ${from}`,
      args,
    );
    const { rows } = await pool.query(
      `SELECT c.id, c.created_at AS "createdAt", c.program, c.generation, c.symbol, c.amount::text AS units, c.rule, c.rate_bps AS "rateBps",
              c.credited, c.rolled_up_from AS "rolledUpFrom", c.payable_at AS "payableAt",
              ben.id AS "beneficiaryId", ben.email AS "beneficiaryEmail", ben.username AS beneficiary,
              buyer.email AS "sourceEmail", buyer.username AS source, p.kind AS "purchaseKind", p.quantity, p.price::text AS price
         ${from} ORDER BY c.created_at DESC, c.id LIMIT ${arg(PAGE_SIZE)} OFFSET ${arg((page - 1) * PAGE_SIZE)}`,
      args,
    );
    return {
      rows: rows.map(({ units, ...c }) => ({ ...c, amount: unitsToUsdt(units), price: c.price ? tidy(c.price) : null })),
      total: agg[0]!.total,
      amountUsdt: unitsToUsdt(agg[0]!.units),
      page,
      pageSize: PAGE_SIZE,
      range: r.label,
    };
  });

  // ======================= Withdrawals =======================
  const W_STATUSES = ['pending_review', 'approved', 'sending', 'sent', 'failed', 'rejected', 'cancelled'];
  app.get('/v1/admin/withdrawals', { preHandler: requireAdmin('process_withdrawals', 'view_finance') }, async (request) => {
    const q = request.query as Record<string, unknown>;
    const status = W_STATUSES.includes(String(q.status)) ? String(q.status) : 'pending_review';
    const args: unknown[] = [status];
    const arg = (v: unknown) => { args.push(v); return `$${args.length}`; };
    const where = ['w.status = $1'];
    const search = String(q.q ?? '').trim();
    if (search) {
      const l = arg(like(search));
      const exact = arg(search.toLowerCase());
      where.push(`(u.email ILIKE ${l} OR u.username ILIKE ${l} OR lower(w.to_address) = ${exact} OR w.tx_hash = ${exact})`);
    }
    const page = pageOf(q);
    const { rows: count } = await pool.query(`SELECT count(*)::int AS total FROM withdrawals w JOIN users u ON u.id = w.user_id WHERE ${where.join(' AND ')}`, args);
    const { rows } = await pool.query(
      `SELECT w.id::text, w.user_id AS "userId", w.to_address AS "toAddress", w.amount::text, w.fee::text, w.net_amount::text AS "netAmount",
              w.status, w.reason, w.tx_hash AS "txHash", w.error, w.created_at AS "createdAt", w.reviewed_at AS "reviewedAt",
              w.sent_at AS "sentAt", u.email, u.username, COALESCE(b.available, 0)::text AS "balanceNow", r.email AS "reviewedBy",
              (SELECT COALESCE(sum(amount), 0) FROM deposits d WHERE d.user_id = w.user_id)::text AS "totalDeposited",
              (SELECT COALESCE(sum(amount), 0) FROM commissions c WHERE c.beneficiary_id = w.user_id AND c.credited)::text AS "commissionUnits"
         FROM withdrawals w JOIN users u ON u.id = w.user_id
         LEFT JOIN usdt_balances b ON b.user_id = w.user_id LEFT JOIN users r ON r.id = w.reviewed_by
        WHERE ${where.join(' AND ')} ORDER BY w.id ${['pending_review', 'approved'].includes(status) ? 'ASC' : 'DESC'}
        LIMIT ${arg(PAGE_SIZE)} OFFSET ${arg((page - 1) * PAGE_SIZE)}`,
      args,
    );
    return {
      rows: rows.map(({ commissionUnits, ...w }) => ({
        ...w, amount: tidy(w.amount), fee: tidy(w.fee), netAmount: tidy(w.netAmount), balanceNow: tidy(w.balanceNow),
        totalDeposited: tidy(w.totalDeposited), totalCommissions: unitsToUsdt(commissionUnits),
      })),
      total: count[0]!.total,
      page,
      pageSize: PAGE_SIZE,
    };
  });

  app.post('/v1/admin/withdrawals/approve', { preHandler: requireAdmin('process_withdrawals') }, async (request) =>
    approveWithdrawals(actorOf(request), (request.body as { ids?: unknown } | undefined)?.ids, request.ip));

  app.post('/v1/admin/withdrawals/:id/reject', { preHandler: requireAdmin('process_withdrawals') }, async (request) => {
    const { id } = z.object({ id: z.string().regex(/^\d+$/) }).parse(request.params);
    return rejectWithdrawal(actorOf(request), id, (request.body as { reason?: unknown } | undefined)?.reason, request.ip);
  });

  // ======================= Run settings (versioned) =======================
  app.get('/v1/admin/settings/run', { preHandler: requireAdmin('view') }, async () => currentSettings());

  /**
   * Changes the settings. Keys that touch prices or commission need `edit_commission`; the others need
   * `edit_settings`. The merged result is validated whole (a total commission above the price is refused).
   */
  app.put('/v1/admin/settings/run', { preHandler: requireAdmin('edit_commission', 'edit_settings') }, async (request) => {
    const body = z.object({ config: z.record(z.unknown()), note: z.string().trim().max(500).optional() }).parse(request.body);
    const { config: current } = await currentSettings();
    const merged = { ...current, ...body.config } as Record<string, unknown>;
    const changed = Object.keys(merged).filter((k) => JSON.stringify(merged[k]) !== JSON.stringify((current as Record<string, unknown>)[k]));
    const perms = request.adminPermissions!;
    if (changed.some((k) => COMMISSION_KEYS.includes(k as keyof RunSettings)) && !perms.includes('edit_commission')) {
      throw ApiError.forbidden('forbidden', 'You do not have permission to change prices or commissions');
    }
    if (changed.some((k) => !COMMISSION_KEYS.includes(k as keyof RunSettings)) && !perms.includes('edit_settings')) {
      throw ApiError.forbidden('forbidden', 'You do not have permission to change system settings');
    }
    if (!changed.length) return currentSettings();
    return transaction((db) => saveSettings(db, { config: merged, actor: actorOf(request), note: body.note ?? null, ip: request.ip }));
  });

  app.get('/v1/admin/settings/run/history', { preHandler: requireAdmin('view_finance') }, async () => {
    const { rows } = await pool.query(
      `SELECT s.id::text, s.config, s.note, s.created_at AS "createdAt", u.email AS "createdBy"
         FROM settings_versions s LEFT JOIN users u ON u.id = s.created_by ORDER BY s.id DESC LIMIT 50`,
    );
    return rows;
  });

  // ======================= Wallet & treasury =======================
  app.get('/v1/admin/wallet', { preHandler: requireAdmin('view_wallet') }, async () => {
    const { rows: queue } = await pool.query(
      `SELECT COALESCE(sum(net_amount) FILTER (WHERE status = 'approved'), 0)::text AS "approvedTotal",
              count(*) FILTER (WHERE status = 'approved')::int AS "approvedCount",
              count(*) FILTER (WHERE status = 'pending_review')::int AS "pendingCount",
              count(*) FILTER (WHERE status = 'sending')::int AS "sendingCount"
         FROM withdrawals`,
    );
    const { rows: unswept } = await pool.query('SELECT COALESCE(sum(amount), 0)::text AS amount, count(*)::int AS n FROM deposits WHERE swept_at IS NULL');
    return {
      payout: await payoutStatus(),
      queue: { ...queue[0], approvedTotal: tidy(queue[0]!.approvedTotal) },
      unsweptDeposits: { amount: tidy(unswept[0]!.amount), n: unswept[0]!.n },
      treasury: await currentTreasury(),
      pendingTreasury: await pendingTreasuryChanges(),
      treasuryDelayHours: env.TREASURY_CHANGE_DELAY_HOURS,
      usdtAddress: env.USDT_TOKEN_ADDRESS ?? null,
      chainId: env.CHAIN_ID,
    };
  });

  const treasuryActor = async (request: FastifyRequest): Promise<TreasuryActor> => {
    const { rows } = await pool.query<{ created_at: Date }>('SELECT created_at FROM sessions WHERE token_hash = $1', [
      hashSecret(request.sessionToken ?? ''),
    ]);
    return { ...actorOf(request), isSuper: request.adminRole === 'super', sessionCreatedAt: rows[0]?.created_at ?? new Date(0) };
  };

  app.post('/v1/admin/treasury/challenge', { preHandler: requireAdmin('treasury') }, async (request) =>
    createTreasuryChallenge(await treasuryActor(request), (request.body as { address?: unknown } | undefined)?.address));

  app.post('/v1/admin/treasury/change', { preHandler: requireAdmin('treasury') }, async (request) => {
    const body = (request.body ?? {}) as { nonce?: unknown; signature?: unknown };
    return requestTreasuryChange(await treasuryActor(request), { nonce: body.nonce, signature: body.signature }, request.ip);
  });

  app.post('/v1/admin/treasury/:id/cancel', { preHandler: requireAdmin('treasury') }, async (request) => {
    const { id } = z.object({ id: z.string().regex(/^\d+$/) }).parse(request.params);
    await cancelTreasuryChange(await treasuryActor(request), id, request.ip);
    return { ok: true };
  });

  // ======================= Staff & permissions =======================
  app.get('/v1/admin/staff', { preHandler: requireAdmin('manage_accounts') }, async () => {
    const { rows } = await pool.query<{ id: string; email: string | null; display_name: string | null; admin_role: AdminRole; admin_permissions: unknown; disabled_at: Date | null; created_at: Date }>(
      `SELECT id, email, display_name, admin_role, admin_permissions, disabled_at, created_at FROM users
        WHERE admin_role IS NOT NULL ORDER BY CASE admin_role WHEN 'super' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, created_at`,
    );
    return {
      staff: rows.map((r) => ({
        id: r.id, email: r.email, name: r.display_name, role: r.admin_role, permissions: permissionsOf(r.admin_role, r.admin_permissions),
        grants: Array.isArray(r.admin_permissions) ? r.admin_permissions : [], suspendedAt: r.disabled_at, createdAt: r.created_at,
      })),
      grantable: GRANTABLE,
      labels: PERMISSION_LABELS,
    };
  });

  /** Grants an `admin` individual permissions on top of their role (replaces the list). */
  app.put('/v1/admin/users/:id/permissions', { preHandler: requireAdmin('manage_accounts') }, async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const { permissions } = z.object({ permissions: z.array(z.string()).max(32) }).parse(request.body);
    const unknown = permissions.filter((p) => !GRANTABLE.includes(p as Permission));
    if (unknown.length) throw ApiError.badRequest('unknown_permission', `Cannot grant: ${unknown.join(', ')}`);
    const actor = actorOf(request);
    if (id === actor.id) throw ApiError.badRequest('own_access', 'You cannot change your own access');
    await transaction(async (db) => {
      const { rows } = await db.query<{ admin_role: AdminRole | null; admin_permissions: unknown }>(
        'SELECT admin_role, admin_permissions FROM users WHERE id = $1 FOR UPDATE',
        [id],
      );
      if (!rows[0]?.admin_role) throw ApiError.notFound('staff_not_found', 'Staff member not found');
      if (rows[0].admin_role !== 'admin') throw ApiError.badRequest('not_admin', 'Only an admin takes individual permissions');
      const next = [...new Set(permissions)];
      await db.query('UPDATE users SET admin_permissions = $2 WHERE id = $1', [id, JSON.stringify(next)]);
      await audit(db, actor, 'staff.permissions', id, { from: rows[0].admin_permissions, to: next }, request.ip);
    });
    return reply.code(204).send();
  });

  // ======================= Audit export =======================
  app.get('/v1/admin/audit.csv', { preHandler: requireAdmin('view_audit') }, async (request, reply) => {
    const q = request.query as Record<string, unknown>;
    const r = dateRange(q, 90);
    const args: unknown[] = [r.from, r.toExclusive];
    const where = ['created_at >= $1 AND created_at < $2'];
    if (q.actor) { args.push(like(String(q.actor))); where.push(`actor_email ILIKE $${args.length}`); }
    if (q.action) { args.push(like(String(q.action))); where.push(`action ILIKE $${args.length}`); }
    const { rows } = await pool.query(
      `SELECT created_at, actor_email, action, target_id, detail, ip FROM admin_audit WHERE ${where.join(' AND ')}
        ORDER BY created_at DESC LIMIT 50000`,
      args,
    );
    const lines = [['timestamp', 'admin', 'action', 'target', 'details', 'ip'].join(',')];
    for (const row of rows) {
      lines.push([row.created_at, row.actor_email ?? 'system', row.action, row.target_id, row.detail, row.ip].map(csvCell).join(','));
    }
    await audit(pool, actorOf(request), 'audit.export', null, { rows: rows.length }, request.ip);
    reply.header('content-type', 'text/csv; charset=utf-8').header('content-disposition', 'attachment; filename="alli-audit.csv"');
    return lines.join('\n');
  });
}

/**
 * Suspends or restores any account. A suspended account is signed out everywhere and cannot sign in.
 * Nobody suspends themselves; only a super admin suspends staff; the last super admin stays.
 */
export async function setSuspended(
  actor: Actor,
  actorRole: AdminRole,
  id: string,
  suspended: boolean,
  reason: string | null,
  ip: string | null,
): Promise<void> {
  if (id === actor.id) throw ApiError.badRequest('own_account', 'You cannot suspend yourself');
  await transaction(async (db) => {
    await db.query(`SELECT pg_advisory_xact_lock(hashtext('admin_roles'))`);
    const { rows } = await db.query<{ admin_role: AdminRole | null }>('SELECT admin_role FROM users WHERE id = $1 FOR UPDATE', [id]);
    const target = rows[0];
    if (!target) throw ApiError.notFound('user_not_found', 'Account not found');
    if (target.admin_role && actorRole !== 'super') throw ApiError.forbidden('forbidden', 'Only a super admin can suspend staff');
    if (suspended) {
      if (target.admin_role === 'super') {
        const { rows: n } = await db.query<{ n: number }>(
          `SELECT count(*)::int AS n FROM users WHERE admin_role = 'super' AND disabled_at IS NULL AND id <> $1`,
          [id],
        );
        if (n[0]!.n === 0) throw ApiError.conflict('last_super_admin', 'This is the last super admin. Promote someone else first.');
      }
      await db.query('UPDATE users SET disabled_at = now(), disabled_reason = $2 WHERE id = $1', [id, reason?.slice(0, 500) ?? null]);
      await db.query('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [id]);
    } else {
      await db.query('UPDATE users SET disabled_at = NULL, disabled_reason = NULL WHERE id = $1', [id]);
    }
    await audit(db, actor, suspended ? 'member.suspend' : 'member.restore', id, { reason }, ip);
  });
}
