import { formatUnits, parseUnits } from 'ethers';

/** USDT on BNB Chain (BEP-20 "BSC-USD") has 18 decimals, and so does every money column. */
export const DECIMALS = 18;

/** "25" | "25.5" | a NUMERIC string from Postgres → bigint base units. Throws on anything else. */
export function toUnits(value: unknown): bigint {
  const s = String(value ?? '').trim();
  if (!/^-?\d+(\.\d+)?$/.test(s)) throw new Error(`Invalid amount: ${String(value)}`);
  // Postgres pads NUMERIC(38,18) to 18 places, which parseUnits accepts. More than 18 is refused.
  return parseUnits(s, DECIMALS);
}

/** bigint base units → a decimal string for a NUMERIC column and for display ("25", "0.5"). */
export function fromUnits(units: bigint): string {
  const s = formatUnits(units, DECIMALS);
  return s.endsWith('.0') ? s.slice(0, -2) : s;
}

/** A NUMERIC string, normalised for an API response ("25.000000000000000000" → "25"). */
export const tidy = (value: string | null | undefined): string => fromUnits(toUnits(value ?? '0'));
