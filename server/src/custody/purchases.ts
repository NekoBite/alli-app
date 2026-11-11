import { pool, transaction, type Db } from '../db/pool.ts';
import { membershipActive } from '../credits/service.ts';
import { ApiError } from '../lib/errors.ts';
import { fromUnits, toUnits } from '../lib/money.ts';
import { post } from './ledger.ts';
import { SETTING_DEFAULTS, currentSettings, levelAmount, type RunSettings } from './settings.ts';

type Queryable = Db | typeof pool;

/**
 * Membership and extra-run sales, and the ALLI RUN commission they pay.
 *
 * This is the live system's model (ALLIAPP-Current, src/services/purchase.js), ported rule for rule:
 *
 *  - A membership purchase pays every commission level; an extra-run purchase pays the PERCENT levels
 *    only (and only when `extraRunCommission` is on). Shoe upgrades pay no commission.
 *  - Level g goes to the g-th sponsor above the buyer in the ALLI RUN tree, for as many levels as the
 *    settings hold. percent = % of the price, fixed = a USDT amount.
 *  - With `requireActiveMembership`, a sponsor whose membership has lapsed is skipped: their share is
 *    NOT passed up (no roll-up, no compression); it stays with the platform and nothing is booked.
 *  - Commission is credited to the sponsor's USDT balance at once, in the buyer's transaction. Either
 *    the debit, the membership, the run credits and every commission happen, or none of them do.
 *  - The total paid can never exceed the price (settings validation forbids it; checked again here).
 */

export type PaidCommission = { generation: number; userId: string; username: string | null; amount: string };

/** The buyer's direct sponsor in ALLI RUN, or null. */
async function runSponsorOf(db: Queryable, userId: string): Promise<string | null> {
  const { rows } = await db.query<{ sponsor_id: string }>(
    `SELECT sponsor_id FROM sponsorships WHERE user_id = $1 AND program = 'run'`,
    [userId],
  );
  return rows[0]?.sponsor_id ?? null;
}

/**
 * Pays commission up the ALLI RUN sponsor chain for one purchase, one generation at a time.
 * Must run inside the purchase's transaction. Idempotent per (intentId, generation).
 */
export async function payRunCommissions(
  db: Db,
  input: {
    buyerId: string;
    purchaseId: string;
    /** Booking key: 'purchase:<id>' for a balance purchase, the payment intent id for a chain one. */
    intentId: string;
    price: bigint;
    cfg: RunSettings;
    now: number;
    percentOnly?: boolean;
  },
): Promise<PaidCommission[]> {
  const { cfg } = input;
  const paid: PaidCommission[] = [];
  let total = 0n;
  let sponsorId = await runSponsorOf(db, input.buyerId);
  for (let i = 0; i < cfg.commissionLevels.length && sponsorId; i += 1) {
    const generation = i + 1;
    const { rows } = await db.query<{ id: string; username: string | null }>('SELECT id, username FROM users WHERE id = $1', [sponsorId]);
    const sponsor = rows[0];
    if (!sponsor) break;
    const level = cfg.commissionLevels[i]!;
    const amount = input.percentOnly && level.type !== 'percent' ? 0n : levelAmount(level, input.price);
    const eligible = !cfg.requireActiveMembership || (await membershipActive(db, sponsor.id, input.now));
    if (eligible && amount > 0n) {
      const { rowCount } = await db.query(
        `INSERT INTO commissions (program, beneficiary_id, buyer_id, generation, symbol, amount, intent_id,
                                  payable_at, created_at, purchase_id, rule, credited)
         VALUES ('run', $1, $2, $3, 'USDT', $4, $5, to_timestamp($6/1000.0), to_timestamp($6/1000.0), $7, $8, true)
         ON CONFLICT (intent_id, generation) DO NOTHING`,
        [sponsor.id, input.buyerId, generation, amount.toString(), input.intentId, input.now, input.purchaseId, `${level.type}:${level.value}`],
      );
      // A replayed fulfilment books nothing twice and credits nothing twice.
      if (rowCount) {
        await post(db, { userId: sponsor.id, amount, kind: 'commission', refType: 'purchase', refId: input.purchaseId });
        total += amount;
        paid.push({ generation, userId: sponsor.id, username: sponsor.username, amount: fromUnits(amount) });
      }
    }
    sponsorId = await runSponsorOf(db, sponsor.id);
  }
  // Belt and braces: settings validation already forbids this.
  if (total > input.price) throw new Error('Commission total exceeds price');
  await db.query('UPDATE purchases SET commission_total = commission_total + $2::numeric WHERE id = $1', [input.purchaseId, fromUnits(total)]);
  return paid;
}

/** Extends the membership by `membershipDays` from its current end (or now) and grants its run credits. */
export async function grantMembership(
  db: Db,
  input: { userId: string; purchaseId: string; cfg: RunSettings; now: number },
): Promise<Date> {
  const periodMs = input.cfg.membershipDays * 86_400_000;
  const { rows } = await db.query<{ active_until: Date }>(
    `INSERT INTO memberships (user_id, active_until) VALUES ($1, to_timestamp($4::float8/1000.0))
     ON CONFLICT (user_id) DO UPDATE
       SET active_until = greatest(memberships.active_until, to_timestamp($2::float8/1000.0)) + ($3::text || ' milliseconds')::interval,
           updated_at = now()
     RETURNING active_until`,
    [input.userId, input.now, String(periodMs), input.now + periodMs],
  );
  if (input.cfg.runCyclesPerMembership > 0) {
    await db.query(
      `INSERT INTO credit_ledger (user_id, delta, reason, purchase_id, month)
       VALUES ($1, $2, 'membership', $3, date_trunc('month', to_timestamp($4/1000.0) AT TIME ZONE 'UTC')::date)`,
      [input.userId, input.cfg.runCyclesPerMembership, input.purchaseId, input.now],
    );
  }
  return rows[0]!.active_until;
}

/** Run credits from an extra-run purchase. They never expire. */
export async function grantExtraRuns(db: Db, input: { userId: string; purchaseId: string; runs: number; now: number }): Promise<void> {
  await db.query(
    `INSERT INTO credit_ledger (user_id, delta, reason, purchase_id, month)
     VALUES ($1, $2, 'pack', $3, date_trunc('month', to_timestamp($4/1000.0) AT TIME ZONE 'UTC')::date)`,
    [input.userId, input.runs, input.purchaseId, input.now],
  );
}

type NewPurchase = {
  userId: string;
  kind: 'membership' | 'extra_runs';
  quantity: number;
  runCycles: number;
  price: bigint;
  settingsId: string;
  source: 'balance' | 'chain';
  paidSymbol?: 'ALLI' | 'USDT';
  intentId?: string | null;
  idempotencyKey?: string | null;
  now: number;
};

export async function insertPurchase(db: Db, p: NewPurchase): Promise<string> {
  try {
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO purchases (user_id, kind, quantity, run_cycles_granted, price, source, paid_symbol, intent_id,
                              settings_version_id, idempotency_key, created_at)
       VALUES ($1, $2, $3, $4, $5::numeric, $6, $7, $8, $9, $10, to_timestamp($11/1000.0)) RETURNING id`,
      [p.userId, p.kind, p.quantity, p.runCycles, fromUnits(p.price), p.source, p.paidSymbol ?? 'USDT', p.intentId ?? null,
        p.settingsId, p.idempotencyKey ?? null, p.now],
    );
    return rows[0]!.id;
  } catch (error) {
    if ((error as { code?: string }).code === '23505') throw ApiError.conflict('duplicate_request', 'Duplicate request');
    throw error;
  }
}

async function findDuplicate(db: Db, userId: string, idempotencyKey: string | null | undefined) {
  if (!idempotencyKey) return null;
  const { rows } = await db.query<{ id: string }>('SELECT id FROM purchases WHERE user_id = $1 AND idempotency_key = $2', [userId, idempotencyKey]);
  return rows[0] ? { purchaseId: rows[0].id, duplicate: true as const } : null;
}

async function lockUser(db: Db, userId: string): Promise<void> {
  const { rows } = await db.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
  if (!rows[0]) throw ApiError.notFound('user_not_found', 'User not found');
}

export type MembershipResult = {
  purchaseId: string;
  price: string;
  membershipExpiresAt: string;
  runCyclesAdded: number;
  commissions: PaidCommission[];
};

/**
 * Buys one membership from the member's USDT balance and pays commissions, in one transaction.
 * Membership time stacks (a renewal extends from the current expiry); run credits are added and
 * never expire.
 */
export async function buyMembership(
  userId: string,
  opts: { idempotencyKey?: string | null; now?: number } = {},
): Promise<MembershipResult | { purchaseId: string; duplicate: true }> {
  const now = opts.now ?? Date.now();
  return transaction(async (db) => {
    const dupe = await findDuplicate(db, userId, opts.idempotencyKey);
    if (dupe) return dupe;
    await lockUser(db, userId);

    const settings = await currentSettings(db);
    const cfg = settings.config;
    const price = toUnits(cfg.membershipPrice);
    const purchaseId = await insertPurchase(db, {
      userId, kind: 'membership', quantity: 1, runCycles: cfg.runCyclesPerMembership, price,
      settingsId: settings.id, source: 'balance', idempotencyKey: opts.idempotencyKey, now,
    });
    await post(db, { userId, amount: -price, kind: 'membership_purchase', refType: 'purchase', refId: purchaseId });
    const expires = await grantMembership(db, { userId, purchaseId, cfg, now });
    const commissions = await payRunCommissions(db, {
      buyerId: userId, purchaseId, intentId: `purchase:${purchaseId}`, price, cfg, now,
    });
    return {
      purchaseId,
      price: fromUnits(price),
      membershipExpiresAt: expires.toISOString(),
      runCyclesAdded: cfg.runCyclesPerMembership,
      commissions,
    };
  });
}

/** Extra runs bought this calendar month (UTC), however they were paid. */
export async function extraRunsThisMonth(db: Queryable, userId: string, now = Date.now()): Promise<number> {
  const d = new Date(now);
  const monthStart = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
  const { rows } = await db.query<{ n: string }>(
    `SELECT COALESCE(sum(quantity), 0)::text AS n FROM purchases
      WHERE user_id = $1 AND kind = 'extra_runs' AND created_at >= $2`,
    [userId, monthStart],
  );
  return Number(rows[0]?.n ?? 0);
}

/**
 * Checks an extra-run purchase against the rules: on sale, an active membership, the monthly cap.
 * Call under the buyer's row lock, so two simultaneous purchases cannot both pass the cap.
 */
export async function assertExtraRunsAllowed(db: Db, userId: string, qty: number, cfg: RunSettings, now: number): Promise<void> {
  if (!Number.isInteger(qty) || qty < 1 || qty > 10_000) {
    throw ApiError.badRequest('invalid_quantity', 'Choose how many run cycles to buy (a whole number)');
  }
  if (toUnits(cfg.extraRunPrice) === 0n) throw ApiError.badRequest('not_on_sale', 'Extra run cycles are not on sale at the moment');
  if (!(await membershipActive(db, userId, now))) {
    throw ApiError.badRequest('membership_required', 'You need an active membership to buy extra run cycles');
  }
  if (cfg.extraRunMaxPerMonth > 0) {
    const used = await extraRunsThisMonth(db, userId, now);
    if (used + qty > cfg.extraRunMaxPerMonth) {
      throw ApiError.badRequest(
        'run_cap',
        `You can buy up to ${cfg.extraRunMaxPerMonth} extra run cycles a month (${Math.max(0, cfg.extraRunMaxPerMonth - used)} left this month)`,
      );
    }
  }
}

export type ExtraRunsResult = { purchaseId: string; price: string; runCyclesAdded: number; commissions: PaidCommission[] };

/**
 * Buys `quantity` extra run credits from the balance, on top of an active membership.
 * Pays the percent commission levels when `extraRunCommission` is on.
 */
export async function buyExtraRuns(
  userId: string,
  quantity: unknown,
  opts: { idempotencyKey?: string | null; now?: number } = {},
): Promise<ExtraRunsResult | { purchaseId: string; duplicate: true }> {
  const now = opts.now ?? Date.now();
  const qty = Number(quantity);
  if (!Number.isInteger(qty) || qty < 1 || qty > 10_000) {
    throw ApiError.badRequest('invalid_quantity', 'Choose how many run cycles to buy (a whole number)');
  }
  return transaction(async (db) => {
    const dupe = await findDuplicate(db, userId, opts.idempotencyKey);
    if (dupe) return dupe;
    await lockUser(db, userId);

    const settings = await currentSettings(db);
    const cfg = settings.config;
    await assertExtraRunsAllowed(db, userId, qty, cfg, now);

    const price = toUnits(cfg.extraRunPrice) * BigInt(qty);
    const purchaseId = await insertPurchase(db, {
      userId, kind: 'extra_runs', quantity: qty, runCycles: qty, price,
      settingsId: settings.id, source: 'balance', idempotencyKey: opts.idempotencyKey, now,
    });
    await post(db, { userId, amount: -price, kind: 'extra_runs_purchase', refType: 'purchase', refId: purchaseId });
    await grantExtraRuns(db, { userId, purchaseId, runs: qty, now });
    const commissions = cfg.extraRunCommission
      ? await payRunCommissions(db, { buyerId: userId, purchaseId, intentId: `purchase:${purchaseId}`, price, cfg, now, percentOnly: true })
      : [];
    return { purchaseId, price: fromUnits(price), runCyclesAdded: qty, commissions };
  });
}

/** One settings version by id (the one a chain quote was priced under). */
export async function settingsVersion(db: Queryable, id: string): Promise<RunSettings> {
  const { rows } = await db.query<{ config: RunSettings }>('SELECT config FROM settings_versions WHERE id = $1', [id]);
  if (!rows[0]) throw new Error(`Settings version ${id} not found`);
  return { ...SETTING_DEFAULTS, ...rows[0].config } as RunSettings;
}

/**
 * Fulfils a membership or extra-run purchase paid on chain through PaymentRouter (USDT or ALLI).
 * The sale is booked like a balance purchase, at the USDT list price of the settings version the quote
 * was priced under, so a sponsor earns the same commission however the buyer paid. Idempotent per
 * intent (purchases.intent_id is unique, and commissions are keyed by the intent).
 */
export async function fulfilChainPurchase(
  db: Db,
  intent: { id: string; user_id: string; kind: 'membership' | 'runs'; symbol: 'ALLI' | 'USDT'; ref: Record<string, unknown> },
  now: number,
): Promise<void> {
  const { rows: seen } = await db.query('SELECT 1 FROM purchases WHERE intent_id = $1', [intent.id]);
  if (seen[0]) return;
  const versionId = String(intent.ref.settingsVersion ?? '');
  const settings = versionId ? { id: versionId, config: await settingsVersion(db, versionId) } : await currentSettings(db);
  const cfg = settings.config;
  const listPrice = toUnits(String(intent.ref.listPriceUsdt ?? (intent.kind === 'membership' ? cfg.membershipPrice : '0')));

  if (intent.kind === 'membership') {
    const purchaseId = await insertPurchase(db, {
      userId: intent.user_id, kind: 'membership', quantity: 1, runCycles: cfg.runCyclesPerMembership, price: listPrice,
      settingsId: settings.id, source: 'chain', paidSymbol: intent.symbol, intentId: intent.id, now,
    });
    await grantMembership(db, { userId: intent.user_id, purchaseId, cfg, now });
    await payRunCommissions(db, { buyerId: intent.user_id, purchaseId, intentId: intent.id, price: listPrice, cfg, now });
    return;
  }

  const runs = Number(intent.ref.runs);
  const purchaseId = await insertPurchase(db, {
    userId: intent.user_id, kind: 'extra_runs', quantity: runs, runCycles: runs, price: listPrice,
    settingsId: settings.id, source: 'chain', paidSymbol: intent.symbol, intentId: intent.id, now,
  });
  // The monthly cap and the membership rule were checked when the quote was issued. A payment that
  // lands afterwards is honoured: refusing credits someone has paid for is worse than a few over the cap.
  await grantExtraRuns(db, { userId: intent.user_id, purchaseId, runs, now });
  if (cfg.extraRunCommission) {
    await payRunCommissions(db, { buyerId: intent.user_id, purchaseId, intentId: intent.id, price: listPrice, cfg, now, percentOnly: true });
  }
}
