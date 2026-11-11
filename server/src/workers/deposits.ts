// The deposit watcher: its own long-running process, separate from the API.
//   npm run worker:deposits --workspace server
import { JsonRpcProvider } from 'ethers';

import { env } from '../config/env.ts';
import { pool } from '../db/pool.ts';
import { scanDeposits } from '../custody/deposits.ts';

if (!env.BSC_RPC_URL || !env.USDT_TOKEN_ADDRESS) {
  console.error('BSC_RPC_URL and USDT_TOKEN_ADDRESS must be set. Use an RPC that allows eth_getLogs (NodeReal, Ankr, QuickNode).');
  process.exit(1);
}

const provider = new JsonRpcProvider(env.BSC_RPC_URL, env.CHAIN_ID, { staticNetwork: true });
const chain = {
  usdtAddress: env.USDT_TOKEN_ADDRESS,
  confirmations: env.DEPOSIT_CONFIRMATIONS,
  startBlock: env.DEPOSIT_START_BLOCK,
  blockChunk: env.DEPOSIT_BLOCK_CHUNK,
};
const INTERVAL_MS = Number(process.env.DEPOSIT_POLL_MS || 15_000);
let stopping = false;

async function loop(): Promise<void> {
  while (!stopping) {
    try {
      const r = await scanDeposits(provider, chain, { info: (o: unknown, m?: string) => console.log(m ?? '', JSON.stringify(o)) });
      if (r) console.log(`scanned ${r.from}-${r.to}, credited ${r.credited}`);
    } catch (err) {
      console.error('deposit scan failed; will retry', err);
    }
    await new Promise((res) => setTimeout(res, INTERVAL_MS));
  }
  await pool.end();
}

for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => { stopping = true; });
void loop();
