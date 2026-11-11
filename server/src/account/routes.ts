import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { currentUser, requireUser } from '../auth/middleware.ts';
import { env } from '../config/env.ts';
import { pool } from '../db/pool.ts';
import { membershipActive } from '../credits/service.ts';
import { balanceOf } from '../custody/ledger.ts';
import { buyExtraRuns, buyMembership, extraRunsThisMonth } from '../custody/purchases.ts';
import { currentSettings } from '../custody/settings.ts';
import { ensureDepositAddress } from '../custody/wallet.ts';
import { cancelWithdrawal, listUserWithdrawals, requestWithdrawal } from '../custody/withdrawals.ts';
import { setPassword } from './passwords.ts';
import { runDownline, setUsername, usdtTransactions } from './service.ts';

const idempotencyKey = (request: FastifyRequest): string | null => {
  const key = request.headers['idempotency-key'];
  return typeof key === 'string' && key.length > 0 && key.length <= 64 ? key : null;
};

/**
 * The member's own account: profile, custodial USDT balance, buying membership and extra runs from
 * it, withdrawals, and their ALLI RUN team. Ported from the live member API (ALLIAPP-Current,
 * routes/me.js).
 */
export async function accountRoutes(app: FastifyInstance): Promise<void> {
  app.get('/v1/account', { preHandler: requireUser }, async (request) => {
    const u = currentUser(request);
    const { config } = await currentSettings();
    const now = Date.now();
    const { rows } = await pool.query<{ sponsor: string | null; active_until: Date | null; credits: string | null }>(
      `SELECT (SELECT s.username FROM sponsorships sp JOIN users s ON s.id = sp.sponsor_id
                WHERE sp.user_id = $1 AND sp.program = 'run') AS sponsor,
              (SELECT active_until FROM memberships WHERE user_id = $1) AS active_until,
              (SELECT COALESCE(sum(delta), 0)::text FROM credit_ledger WHERE user_id = $1) AS credits`,
      [u.id],
    );
    const r = rows[0]!;
    return {
      email: u.email,
      username: u.username,
      joinedAt: u.createdAt,
      hasPassword: u.hasPassword,
      needsPassword: !u.isStaff && !u.hasPassword && !!u.email,
      sponsor: r.sponsor,
      balance: await balanceOf(pool, u.id),
      depositAddress: await ensureDepositAddress(pool, u.id),
      membership: {
        active: !!r.active_until && r.active_until.getTime() > now,
        expiresAt: r.active_until ? r.active_until.toISOString() : null,
      },
      runCredits: Number(r.credits ?? 0),
      referralLink: u.username ? `${env.PUBLIC_URL.replace(/\/$/, '')}/r/${u.username}` : null,
      membershipPrice: config.membershipPrice,
      membershipDays: config.membershipDays,
      runCyclesPerMembership: config.runCyclesPerMembership,
      extraRuns: {
        price: config.extraRunPrice,
        onSale: Number(config.extraRunPrice) > 0,
        maxPerMonth: config.extraRunMaxPerMonth,
        boughtThisMonth: await extraRunsThisMonth(pool, u.id, now),
      },
      withdrawals: {
        enabled: config.withdrawalsEnabled,
        min: config.minWithdrawal,
        fee: config.withdrawalFee,
        dailyLimit: config.dailyWithdrawalLimit,
      },
    };
  });

  app.put('/v1/account/username', { preHandler: requireUser }, async (request) => ({
    username: await setUsername(currentUser(request).id, (request.body as { username?: unknown } | undefined)?.username),
  }));

  app.put('/v1/account/password', {
    preHandler: requireUser,
    config: { rateLimit: { max: 10, timeWindow: '10 minutes' } },
    handler: async (request, reply) => {
      await setPassword(currentUser(request).id, request.sessionToken!, (request.body as { password?: unknown } | undefined)?.password);
      return reply.code(204).send();
    },
  });

  app.post('/v1/account/membership', {
    preHandler: requireUser,
    config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
    handler: async (request) => buyMembership(currentUser(request).id, { idempotencyKey: idempotencyKey(request) }),
  });

  app.post('/v1/account/extra-runs', {
    preHandler: requireUser,
    config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
    handler: async (request) =>
      buyExtraRuns(currentUser(request).id, (request.body as { quantity?: unknown } | undefined)?.quantity, {
        idempotencyKey: idempotencyKey(request),
      }),
  });

  app.get('/v1/account/withdrawals', { preHandler: requireUser }, async (request) => listUserWithdrawals(currentUser(request).id));

  app.post('/v1/account/withdrawals', {
    preHandler: requireUser,
    config: { rateLimit: { max: 5, timeWindow: '1 minute' } },
    handler: async (request) => {
      const body = (request.body ?? {}) as { toAddress?: unknown; amount?: unknown };
      return requestWithdrawal({
        userId: currentUser(request).id, toAddress: body.toAddress, amount: body.amount, idempotencyKey: idempotencyKey(request),
      });
    },
  });

  app.post('/v1/account/withdrawals/:id/cancel', { preHandler: requireUser }, async (request) => {
    const { id } = z.object({ id: z.string().regex(/^\d+$/) }).parse(request.params);
    return cancelWithdrawal(currentUser(request).id, id);
  });

  app.get('/v1/account/transactions', { preHandler: requireUser }, async (request) => usdtTransactions(currentUser(request).id));

  app.get('/v1/account/downline', { preHandler: requireUser }, async (request) => {
    const { config } = await currentSettings();
    const depth = Math.max(1, config.commissionLevels.length);
    const user = currentUser(request);
    return {
      generations: depth,
      earning: !config.requireActiveMembership || (await membershipActive(pool, user.id)),
      members: await runDownline(user.id, depth),
    };
  });
}
