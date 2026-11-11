import { Interface, JsonRpcProvider, Transaction, Wallet } from 'ethers';

import { pool, transaction } from '../db/pool.ts';
import { fromUnits, tidy, toUnits } from '../lib/money.ts';
import { notifyUser, refundWithdrawal, type WithdrawalRow } from './withdrawals.ts';

/**
 * The payout worker (ported from ALLIAPP-Current, services/payouts.js and lib/payout.js). It is the
 * only process that holds PAYOUT_PRIVATE_KEY, and it sends one withdrawal at a time from a payout
 * wallet that holds only a float of USDT plus BNB for gas.
 *
 * It saves the signed transaction BEFORE broadcasting it. After a crash or a network error it
 * re-broadcasts that exact transaction instead of signing a new one, so nobody is paid twice.
 */

const STATUS_KEY = 'payout.status';

async function setStatus(status: Record<string, unknown>): Promise<void> {
  await pool.query(
    `INSERT INTO worker_state (name, value) VALUES ($1, $2)
     ON CONFLICT (name) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [STATUS_KEY, JSON.stringify({ ...status, at: new Date().toISOString() })],
  );
}

export async function payoutStatus(): Promise<Record<string, unknown> | null> {
  const { rows } = await pool.query<{ value: string }>('SELECT value FROM worker_state WHERE name = $1', [STATUS_KEY]);
  return rows[0] ? (JSON.parse(rows[0].value) as Record<string, unknown>) : null;
}

/** What the worker needs from the chain. createPayoutWallet is the real one; tests pass a fake. */
export type PayoutWallet = {
  address: string;
  getUsdtBalance(): Promise<bigint>;
  getNativeBalance(): Promise<bigint>;
  getBlockNumber(): Promise<number>;
  getNonce(blockTag: 'latest' | 'pending'): Promise<number>;
  signTransfer(t: { to: string; amount: bigint; nonce: number }): Promise<{ raw: string; hash: string }>;
  broadcast(raw: string): Promise<void>;
  getReceipt(hash: string): Promise<{ status: number | null; blockNumber: number } | null>;
};

const ERC20 = new Interface([
  'function transfer(address to, uint256 amount) returns (bool)',
  'function balanceOf(address owner) view returns (uint256)',
]);

export function createPayoutWallet(c: { rpcUrl: string; privateKey: string; usdtAddress: string; chainId: number }): PayoutWallet {
  const provider = new JsonRpcProvider(c.rpcUrl, c.chainId, { staticNetwork: true });
  const wallet = new Wallet(c.privateKey, provider);
  return {
    address: wallet.address,
    async getUsdtBalance() {
      const out = await provider.call({ to: c.usdtAddress, data: ERC20.encodeFunctionData('balanceOf', [wallet.address]) });
      return ERC20.decodeFunctionResult('balanceOf', out)[0] as bigint;
    },
    getNativeBalance: () => provider.getBalance(wallet.address),
    getBlockNumber: () => provider.getBlockNumber(),
    getNonce: (blockTag) => provider.getTransactionCount(wallet.address, blockTag),
    async signTransfer({ to, amount, nonce }) {
      const data = ERC20.encodeFunctionData('transfer', [to, amount]);
      const [gas, fees] = await Promise.all([
        provider.estimateGas({ from: wallet.address, to: c.usdtAddress, data }),
        provider.getFeeData(),
      ]);
      const raw = await wallet.signTransaction({
        type: 0,
        chainId: BigInt(c.chainId),
        to: c.usdtAddress,
        data,
        nonce,
        gasLimit: (gas * 12n) / 10n, // 20% headroom
        gasPrice: fees.gasPrice,
      });
      return { raw, hash: Transaction.from(raw).hash! };
    },
    async broadcast(raw) {
      try {
        await provider.broadcastTransaction(raw);
      } catch (err) {
        // Re-broadcasting a transaction the node already has is fine.
        if (/already known|known transaction|ALREADY_EXISTS/i.test(String((err as Error)?.message))) return;
        throw err;
      }
    },
    async getReceipt(hash) {
      const r = await provider.getTransactionReceipt(hash);
      return r ? { status: r.status, blockNumber: r.blockNumber } : null;
    },
  };
}

const short = (err: unknown) =>
  String((err as { shortMessage?: string })?.shortMessage || (err as Error)?.message || err).slice(0, 900);

const explorer = (hash: string) => `https://bscscan.com/tx/${hash}`;

export type PayoutStep = { action: string; id?: string; hash?: string; error?: string; message?: string };

/**
 * One step of the worker. Handles at most one withdrawal per call, in this order:
 *  1. a withdrawal already 'sending': check its receipt, re-broadcast the SAME signed tx, or close it;
 *  2. otherwise the oldest 'approved' one: check funds, sign, save, then broadcast.
 */
export async function processNextPayout(
  payout: PayoutWallet,
  opts: { confirmations?: number; minNative?: bigint } = {},
): Promise<PayoutStep> {
  const confirmations = opts.confirmations ?? 3;
  const minNative = opts.minNative ?? toUnits('0.005');

  // ---- 1. In-flight transaction ----
  const { rows: inflightRows } = await pool.query<WithdrawalRow>(
    "SELECT * FROM withdrawals WHERE status = 'sending' ORDER BY id LIMIT 1",
  );
  const inflight = inflightRows[0];
  if (inflight) {
    const receipt = await payout.getReceipt(inflight.tx_hash!);
    if (receipt) {
      if (receipt.status === 1) {
        const head = await payout.getBlockNumber();
        if (head - receipt.blockNumber + 1 < confirmations) return { action: 'confirming', id: inflight.id };
        await pool.query(
          `UPDATE withdrawals SET status = 'sent', block_number = $2, sent_at = now(), error = NULL
            WHERE id = $1 AND status = 'sending'`,
          [inflight.id, receipt.blockNumber],
        );
        await notifyUser(inflight.user_id, 'Your ALLI withdrawal was sent',
          `${tidy(inflight.net_amount)} USDT was sent to ${inflight.to_address}.\n\nTransaction: ${explorer(inflight.tx_hash!)}`);
        return { action: 'sent', id: inflight.id };
      }
      // Reverted: no USDT moved, so the member gets the full amount back.
      await transaction((db) => refundWithdrawal(db, inflight, 'failed', { error: 'Transaction reverted on chain' }));
      await notifyUser(inflight.user_id, 'Your ALLI withdrawal failed',
        `Your withdrawal of ${tidy(inflight.amount)} USDT could not be completed. The full amount is back in your balance.`);
      return { action: 'failed', id: inflight.id };
    }

    // No receipt. If the wallet's confirmed nonce has moved past ours, another transaction took that
    // nonce and ours can never be mined, so it is safe to refund.
    const minedNonce = await payout.getNonce('latest');
    if (minedNonce > Number(inflight.tx_nonce)) {
      // Ours may have been mined between the two calls above: look again before refunding, or the
      // member would be paid on chain AND refunded.
      if (await payout.getReceipt(inflight.tx_hash!)) return { action: 'recheck', id: inflight.id };
      await transaction((db) => refundWithdrawal(db, inflight, 'failed', { error: 'Transaction was dropped and replaced' }));
      return { action: 'dropped', id: inflight.id };
    }

    // Still pending or never reached the network: broadcast the exact same signed transaction again.
    try {
      await payout.broadcast(inflight.raw_tx!);
    } catch (err) {
      await pool.query('UPDATE withdrawals SET error = $2 WHERE id = $1', [inflight.id, short(err)]);
      await setStatus({ message: `Withdrawal #${inflight.id} is stuck: ${short(err)}` });
      return { action: 'stuck', id: inflight.id, error: short(err) };
    }
    return { action: 'waiting', id: inflight.id };
  }

  // ---- 2. Next approved withdrawal ----
  const { rows: nextRows } = await pool.query<WithdrawalRow>("SELECT * FROM withdrawals WHERE status = 'approved' ORDER BY id LIMIT 1");
  const next = nextRows[0];
  const [usdt, native] = await Promise.all([payout.getUsdtBalance(), payout.getNativeBalance()]);
  if (!next) {
    await setStatus({ address: payout.address, usdt: fromUnits(usdt), bnb: fromUnits(native), message: 'idle' });
    return { action: 'idle' };
  }

  const net = toUnits(next.net_amount);
  if (usdt < net || native < minNative) {
    const message = usdt < net
      ? `Payout wallet needs more USDT (has ${fromUnits(usdt)}, next withdrawal needs ${fromUnits(net)})`
      : `Payout wallet needs more BNB for gas (has ${fromUnits(native)})`;
    await setStatus({ address: payout.address, usdt: fromUnits(usdt), bnb: fromUnits(native), message });
    return { action: 'insufficient', id: next.id, message };
  }

  const nonce = await payout.getNonce('pending');
  const { raw, hash } = await payout.signTransfer({ to: next.to_address, amount: net, nonce });

  // Save the signed transaction BEFORE broadcasting. If an admin rejected it meanwhile, nothing is sent.
  const { rowCount } = await pool.query(
    `UPDATE withdrawals SET status = 'sending', raw_tx = $2, tx_hash = $3, tx_nonce = $4, broadcast_at = now()
      WHERE id = $1 AND status = 'approved'`,
    [next.id, raw, hash, nonce],
  );
  if (rowCount !== 1) return { action: 'skipped', id: next.id };

  try {
    await payout.broadcast(raw);
  } catch (err) {
    // Left in 'sending': the next step re-broadcasts the same transaction or closes it safely.
    await pool.query('UPDATE withdrawals SET error = $2 WHERE id = $1', [next.id, short(err)]);
    return { action: 'broadcast_error', id: next.id, error: short(err) };
  }
  await setStatus({ address: payout.address, usdt: fromUnits(usdt - net), bnb: fromUnits(native), message: `sending #${next.id}` });
  return { action: 'broadcast', id: next.id, hash };
}
