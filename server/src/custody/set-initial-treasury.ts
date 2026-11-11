// Once, before launch:  npm run set-initial-treasury --workspace server -- 0xTreasuryAddress
// Later changes go through the back office (super admin + wallet signature + waiting period).
import { pool } from '../db/pool.ts';
import { setInitialTreasury } from './treasury.ts';

const address = process.argv[2];
if (!address) {
  console.error('Usage: npm run set-initial-treasury --workspace server -- <0x address>');
  process.exit(1);
}
try {
  console.log(`Treasury set to ${await setInitialTreasury(address)}`);
} catch (err) {
  console.error((err as Error).message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
