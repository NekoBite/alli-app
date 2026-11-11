import { pool, type Db } from '../db/pool.ts';
import { ApiError } from '../lib/errors.ts';
import { fromUnits, toUnits } from '../lib/money.ts';
import { audit, type Actor } from '../admin/audit.ts';

type Queryable = Db | typeof pool;

/**
 * Business settings for ALLI RUN memberships, commissions, withdrawals and sign-up, versioned: every
 * change is a new `settings_versions` row. Ported from the live back end (ALLIAPP-Current,
 * src/services/settings.js) with the same keys, defaults and validation, so the two cannot disagree
 * about what a purchase pays.
 */
export type CommissionLevel = { type: 'percent' | 'fixed'; value: string };

export type RunSettings = {
  /** USDT. */
  membershipPrice: string;
  membershipDays: number;
  runCyclesPerMembership: number;
  /** A sponsor whose membership has lapsed earns nothing (their share stays with the platform). */
  requireActiveMembership: boolean;
  /** Level 1 is the direct sponsor. percent = % of the price; fixed = a USDT amount. */
  commissionLevels: CommissionLevel[];
  maintenanceMode: boolean;
  maintenanceMessage: string;
  /** New accounts only through a valid invite. */
  referralRequired: boolean;
  withdrawalsEnabled: boolean;
  minWithdrawal: string;
  withdrawalFee: string;
  /** 0 = no limit. */
  dailyWithdrawalLimit: string;
  /** Requests at or below this skip review. '0' = review everything. */
  autoApproveBelow: string;
  /** USDT per extra run. '0' = not for sale. */
  extraRunPrice: string;
  /** Per member per calendar month (UTC). 0 = no cap. */
  extraRunMaxPerMonth: number;
  /** Extra-run purchases pay the PERCENT levels only. */
  extraRunCommission: boolean;
};

/** Keys older saved versions may lack. Cautious launch values: withdrawals off, everything reviewed. */
export const SETTING_DEFAULTS = Object.freeze({
  maintenanceMode: false,
  maintenanceMessage: 'ALLI is being upgraded. Please check back soon.',
  referralRequired: false,
  withdrawalsEnabled: false,
  minWithdrawal: '10',
  withdrawalFee: '0',
  dailyWithdrawalLimit: '1000',
  autoApproveBelow: '0',
  extraRunPrice: '0',
  extraRunMaxPerMonth: 300,
  // A fixed 5 USDT level on a 0.83 USDT purchase would pay out more than the platform earned, so
  // extra runs pay the percent levels only.
  extraRunCommission: true,
});

/** Keys that change prices or commission; changing them needs the `edit_commission` permission. */
export const COMMISSION_KEYS: readonly (keyof RunSettings)[] = [
  'membershipPrice', 'membershipDays', 'runCyclesPerMembership', 'requireActiveMembership', 'commissionLevels',
  'extraRunPrice', 'extraRunMaxPerMonth', 'extraRunCommission',
];

const MAX_LEVELS = 20;

const bad = (message: string) => ApiError.badRequest('invalid_settings', message);

export type SettingsVersion = { id: string; config: RunSettings; createdAt: string };

/** The settings in force: the newest version, with defaults filled in. */
export async function currentSettings(db: Queryable = pool): Promise<SettingsVersion> {
  const { rows } = await db.query<{ id: string; config: Partial<RunSettings>; created_at: Date }>(
    'SELECT id::text, config, created_at FROM settings_versions ORDER BY id DESC LIMIT 1',
  );
  if (!rows[0]) throw new Error('No settings found — run migrations');
  return {
    id: rows[0].id,
    config: { ...SETTING_DEFAULTS, ...rows[0].config } as RunSettings,
    createdAt: rows[0].created_at.toISOString(),
  };
}

/**
 * Commission for one level on a price, in base units.
 *   percent: value is a percentage of the price ("10" = 10%, "2.5" = 2.5%)
 *   fixed:   value is a USDT amount
 */
export function levelAmount(level: CommissionLevel, priceUnits: bigint): bigint {
  const v = toUnits(level.value);
  if (level.type === 'fixed') return v;
  // price × pct / 100, with pct carried at 18 decimals. Rounds down: never pays a fraction too much.
  return (priceUnits * v) / (100n * 10n ** 18n);
}

function units(value: unknown, message: string): bigint {
  try {
    return toUnits(value);
  } catch {
    throw bad(message);
  }
}

/** Throws unless `cfg` is a complete, safe settings object. Returns a normalised copy. */
export function validateSettings(cfg: unknown): RunSettings {
  if (!cfg || typeof cfg !== 'object') throw bad('Settings must be an object');
  const c = cfg as Record<string, unknown>;
  const out = {} as RunSettings;

  const price = units(c.membershipPrice, 'membershipPrice must be a number');
  if (price <= 0n) throw bad('membershipPrice must be greater than 0');
  out.membershipPrice = fromUnits(price);

  for (const key of ['membershipDays', 'runCyclesPerMembership'] as const) {
    const n = c[key];
    if (!Number.isInteger(n) || (n as number) < 0 || (n as number) > 3650) {
      throw bad(`${key} must be a whole number between 0 and 3650`);
    }
    out[key] = n as number;
  }
  if (out.membershipDays === 0) throw bad('membershipDays must be at least 1');

  out.requireActiveMembership = c.requireActiveMembership !== false;

  if (!Array.isArray(c.commissionLevels)) throw bad('commissionLevels must be a list');
  if (c.commissionLevels.length > MAX_LEVELS) throw bad(`At most ${MAX_LEVELS} commission levels`);
  let total = 0n;
  out.commissionLevels = c.commissionLevels.map((lvl: unknown, i: number) => {
    const gen = i + 1;
    const l = lvl as { type?: unknown; value?: unknown } | null;
    if (!l || (l.type !== 'percent' && l.type !== 'fixed')) throw bad(`Gen ${gen}: type must be "percent" or "fixed"`);
    const v = units(l.value, `Gen ${gen}: value must be a number`);
    if (v < 0n) throw bad(`Gen ${gen}: value cannot be negative`);
    if (l.type === 'percent' && v > toUnits('100')) throw bad(`Gen ${gen}: percent cannot exceed 100`);
    const norm: CommissionLevel = { type: l.type, value: fromUnits(v) };
    total += levelAmount(norm, price);
    return norm;
  });

  // The guard that matters most: one typo must never let the system pay out more than it collected.
  if (total > price) {
    throw bad(`Total commission (${fromUnits(total)} USDT) exceeds the membership price (${fromUnits(price)} USDT)`);
  }

  const w = { ...SETTING_DEFAULTS, ...c } as Record<string, unknown>;
  out.maintenanceMode = w.maintenanceMode === true;
  out.maintenanceMessage = String(w.maintenanceMessage ?? '').trim().slice(0, 300) || SETTING_DEFAULTS.maintenanceMessage;
  out.referralRequired = w.referralRequired === true;
  out.withdrawalsEnabled = w.withdrawalsEnabled === true;
  for (const key of ['minWithdrawal', 'withdrawalFee', 'dailyWithdrawalLimit', 'autoApproveBelow'] as const) {
    const v = units(w[key], `${key} must be a number`);
    if (v < 0n) throw bad(`${key} cannot be negative`);
    out[key] = fromUnits(v);
  }
  const runPrice = units(w.extraRunPrice, 'extraRunPrice must be a number');
  if (runPrice < 0n) throw bad('extraRunPrice cannot be negative');
  out.extraRunPrice = fromUnits(runPrice);
  const cap = w.extraRunMaxPerMonth;
  if (!Number.isInteger(cap) || (cap as number) < 0 || (cap as number) > 100_000) {
    throw bad('extraRunMaxPerMonth must be a whole number from 0 to 100000');
  }
  out.extraRunMaxPerMonth = cap as number;
  out.extraRunCommission = w.extraRunCommission !== false;
  // Same guard as memberships: percent levels on extra runs must never total more than 100%.
  const percentTotal = out.commissionLevels.filter((l) => l.type === 'percent').reduce((a, l) => a + toUnits(l.value), 0n);
  if (out.extraRunCommission && percentTotal > toUnits('100')) {
    throw bad('Percent commission levels total more than 100%, which extra-run purchases would pay out');
  }

  if (toUnits(out.withdrawalFee) >= toUnits(out.minWithdrawal)) {
    throw bad('withdrawalFee must be smaller than minWithdrawal, or users could receive nothing');
  }
  return out;
}

/** Writes a new version (validated) and audits the before/after in the same transaction. */
export async function saveSettings(
  db: Db,
  input: { config: unknown; actor: Actor | null; note?: string | null; ip?: string | null },
): Promise<SettingsVersion> {
  const normalised = validateSettings(input.config);
  // One writer at a time, so two admins cannot each base a change on the same "before".
  await db.query(`SELECT pg_advisory_xact_lock(hashtext('settings_versions'))`);
  const before = await currentSettings(db);
  const { rows } = await db.query<{ id: string; created_at: Date }>(
    'INSERT INTO settings_versions (config, created_by, note) VALUES ($1, $2, $3) RETURNING id::text, created_at',
    [JSON.stringify(normalised), input.actor?.id ?? null, input.note ?? null],
  );
  await audit(db, input.actor, 'settings.update', null, {
    versionId: rows[0]!.id, before: before.config, after: normalised, note: input.note ?? null,
  }, input.ip ?? null);
  return { id: rows[0]!.id, config: normalised, createdAt: rows[0]!.created_at.toISOString() };
}
