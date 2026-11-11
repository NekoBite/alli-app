import { HDNodeVoidWallet, HDNodeWallet, getAddress, isAddress } from 'ethers';

import { pool, type Db } from '../db/pool.ts';
import { env } from '../config/env.ts';

/**
 * A member's deposit address, derived from the account-level extended PUBLIC key (m/44'/60'/0') at
 * 0/<hd_index>. The server can derive addresses but cannot move funds: the seed stays offline, and
 * the sweeper derives the same keys at m/44'/60'/0'/0/<hd_index>.
 */
export function depositAddressFor(xpub: string, index: number): string {
  if (!xpub) throw new Error('DEPOSIT_XPUB is not configured');
  if (!Number.isInteger(index) || index < 0 || index >= 2 ** 31) throw new Error('Invalid derivation index');
  const node = HDNodeWallet.fromExtendedKey(xpub);
  if (!(node instanceof HDNodeVoidWallet)) {
    // Refuse an xprv: the web server must never hold spending keys.
    throw new Error('DEPOSIT_XPUB must be an extended PUBLIC key (xpub), not a private key');
  }
  return node.derivePath(`0/${index}`).address;
}

export function normaliseAddress(addr: unknown): string | null {
  if (typeof addr !== 'string' || !isAddress(addr)) return null;
  return getAddress(addr.toLowerCase());
}

/**
 * The member's deposit address, assigned on first ask (every account has a unique hd_index from
 * birth, so the address is the same whenever it is derived). Null while no xpub is configured.
 */
export async function ensureDepositAddress(db: Db | typeof pool, userId: string, xpub = env.DEPOSIT_XPUB ?? ''): Promise<string | null> {
  const { rows } = await db.query<{ deposit_address: string | null; hd_index: string }>(
    'SELECT deposit_address, hd_index::text FROM users WHERE id = $1',
    [userId],
  );
  const row = rows[0];
  if (!row) return null;
  if (row.deposit_address) return row.deposit_address;
  if (!xpub) return null;
  const address = depositAddressFor(xpub, Number(row.hd_index));
  await db.query('UPDATE users SET deposit_address = $2 WHERE id = $1 AND deposit_address IS NULL', [userId, address]);
  return address;
}
