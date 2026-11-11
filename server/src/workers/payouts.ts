// The payout worker: sends approved withdrawals from the payout hot wallet. Run it as its own process
// with PAYOUT_PRIVATE_KEY in ITS environment only, never the API's:
//   npm run worker:payouts --workspace server      (reads .env.payout)
import { env } from '../config/env.ts';
import { pool } from '../db/pool.ts';
import { toUnits } from '../lib/money.ts';
import { createPayoutWallet, processNextPayout } from '../custody/payouts.ts';

const key = process.env.PAYOUT_PRIVATE_KEY;
if (!env.BSC_RPC_URL || !env.USDT_TOKEN_ADDRESS || !key) {
  console.error('BSC_RPC_URL, USDT_TOKEN_ADDRESS and PAYOUT_PRIVATE_KEY must be set for the payout worker.');
  process.exit(1);
}

const payout = createPayoutWallet({ rpcUrl: env.BSC_RPC_URL, privateKey: key, usdtAddress: env.USDT_TOKEN_ADDRESS, chainId: env.CHAIN_ID });
const opts = {
  confirmations: Number(process.env.PAYOUT_CONFIRMATIONS || 3),
  minNative: toUnits(process.env.PAYOUT_MIN_BNB || '0.005'),
};
const IDLE_MS = Number(process.env.PAYOUT_POLL_MS || 10_000);
let stopping = false;

console.log(`payout worker started for ${payout.address}`);

async function loop(): Promise<void> {
  while (!stopping) {
    let wait = IDLE_MS;
    try {
      const r = await processNextPayout(payout, opts);
      if (r.action !== 'idle') console.log(JSON.stringify(r));
      // Keep going quickly while there is work; back off when idle, waiting or out of funds.
      if (['sent', 'failed', 'dropped', 'broadcast', 'skipped'].includes(r.action)) wait = 1_000;
      if (['confirming', 'waiting'].includes(r.action)) wait = 3_000;
    } catch (err) {
      console.error('payout step failed; will retry', err);
    }
    await new Promise((res) => setTimeout(res, wait));
  }
  await pool.end();
}

for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => { stopping = true; });
void loop();
