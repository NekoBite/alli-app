import { getAddress, id as keccakId, zeroPadValue } from 'ethers';

import { pool, transaction } from '../db/pool.ts';
import { fromUnits } from '../lib/money.ts';
import { post } from './ledger.ts';

/**
 * The deposit watcher (ported from ALLIAPP-Current, services/deposits.js): credits USDT transfers into
 * members' deposit addresses once, after enough confirmations.
 */

export const TRANSFER_TOPIC = keccakId('Transfer(address,address,uint256)');
const CURSOR = 'deposits.last_block';
// RPC providers cap OR-lists in topic filters; stay well under common limits.
const ADDRESS_BATCH = 200;

const topicToAddress = (t: string) => getAddress(`0x${t.slice(-40)}`);

async function getCursor(startBlock: number): Promise<number> {
  const { rows } = await pool.query<{ value: string }>('SELECT value FROM worker_state WHERE name = $1', [CURSOR]);
  return rows[0] ? Number(rows[0].value) : startBlock - 1;
}

async function setCursor(block: number): Promise<void> {
  await pool.query(
    `INSERT INTO worker_state (name, value) VALUES ($1, $2)
     ON CONFLICT (name) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [CURSOR, String(block)],
  );
}

/**
 * Credits one on-chain USDT transfer. The unique (tx_hash, log_index) key makes it idempotent: a log
 * seen twice (restart, overlapping scan) is credited once. True when newly credited.
 */
export async function creditDeposit(d: {
  userId: string;
  txHash: string;
  logIndex: number;
  blockNumber: number;
  from: string;
  amount: bigint;
}): Promise<boolean> {
  if (d.amount <= 0n) return false;
  return transaction(async (db) => {
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO deposits (user_id, tx_hash, log_index, block_number, from_address, amount)
       VALUES ($1, $2, $3, $4, $5, $6::numeric) ON CONFLICT (tx_hash, log_index) DO NOTHING RETURNING id::text`,
      [d.userId, d.txHash.toLowerCase(), d.logIndex, d.blockNumber, d.from, fromUnits(d.amount)],
    );
    if (!rows[0]) return false;
    await post(db, { userId: d.userId, amount: d.amount, kind: 'deposit', refType: 'deposit', refId: rows[0].id });
    return true;
  });
}

export type LogProvider = {
  getBlockNumber(): Promise<number>;
  getLogs(filter: { address: string; fromBlock: number; toBlock: number; topics: (string | string[] | null)[] }): Promise<
    { topics: readonly string[]; data: string; transactionHash: string; blockNumber: number; index?: number; logIndex?: number }[]
  >;
};

export type ChainConfig = { usdtAddress: string; confirmations: number; startBlock: number; blockChunk: number };

/**
 * Scans confirmed blocks since the last run for USDT transfers into deposit addresses.
 * Returns { from, to, credited }, or null when there is nothing new to scan.
 */
export async function scanDeposits(provider: LogProvider, chain: ChainConfig, log: Pick<Console, 'info'> = console) {
  const head = await provider.getBlockNumber();
  const safeHead = head - chain.confirmations;
  const last = await getCursor(chain.startBlock || safeHead);
  if (safeHead <= last) return null;

  const { rows: users } = await pool.query<{ id: string; deposit_address: string }>(
    'SELECT id, deposit_address FROM users WHERE deposit_address IS NOT NULL',
  );
  const byAddress = new Map(users.map((u) => [getAddress(u.deposit_address.toLowerCase()), u.id]));
  const addrTopics = users.map((u) => zeroPadValue(u.deposit_address.toLowerCase(), 32));

  let credited = 0;
  let from = last + 1;
  while (from <= safeHead) {
    const to = Math.min(from + chain.blockChunk - 1, safeHead);
    for (let i = 0; i < addrTopics.length; i += ADDRESS_BATCH) {
      const logs = await provider.getLogs({
        address: chain.usdtAddress,
        fromBlock: from,
        toBlock: to,
        topics: [TRANSFER_TOPIC, null, addrTopics.slice(i, i + ADDRESS_BATCH)],
      });
      for (const lg of logs) {
        const userId = byAddress.get(topicToAddress(lg.topics[2]!));
        if (!userId) continue;
        const ok = await creditDeposit({
          userId,
          txHash: lg.transactionHash,
          logIndex: lg.index ?? lg.logIndex ?? 0,
          blockNumber: lg.blockNumber,
          from: topicToAddress(lg.topics[1]!),
          amount: BigInt(lg.data),
        });
        if (ok) {
          credited += 1;
          log.info({ userId, tx: lg.transactionHash, amount: fromUnits(BigInt(lg.data)) }, 'deposit credited');
        }
      }
    }
    // Advance only after the whole range is processed, so a crash re-scans rather than skips.
    await setCursor(to);
    from = to + 1;
  }
  return { from: last + 1, to: safeHead, credited };
}
